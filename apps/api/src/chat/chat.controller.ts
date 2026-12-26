import {
  BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch,
  Post, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { ChatService } from "./chat.service";
import { ChatGateway } from "./chat.gateway";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";
import { ChatAdminService } from "./chat.admin";

@Controller("chat")
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private chat: ChatService, private gateway: ChatGateway, private admin: ChatAdminService) {}

  @Get("contacts")
  contacts(@Req() req: AuthedRequest) {
    return this.chat.contacts(req.user.sub);
  }

  @Post("dm")
  createDM(@Req() req: AuthedRequest, @Body("userId") userId: number) {
    return this.chat.createDM(req.user.sub, userId);
  }

  @Post("group")
  createGroup(
    @Req() req: AuthedRequest,
    @Body() body: { name: string; memberIds: number[] },
  ) {
    return this.chat.createGroup(req.user.sub, body.name, body.memberIds);
  }

  @Get("rooms")
  async listRooms(@Req() req: AuthedRequest) {
    this.chat.touch(req.user.sub);
    return this.chat.listRooms(req.user.sub);
  }

  @Get("starred")
  starred(@Req() req: AuthedRequest) {
    return this.chat.listStarred(req.user.sub);
  }

  /** Lets clients show "chat is turned off" before the user types. */
  @Get("status")
  async status() {
    const s = await this.admin.getSettings();
    return { enabled: s.enabled };
  }

  // ── admin (metadata only — message text of private chats is never exposed) ──
  @Get("admin/overview")
  @UseGuards(RolesGuard) @Roles("super_admin", "director", "hr")
  adminOverview() { return this.admin.overview(); }

  @Get("admin/rooms")
  @UseGuards(RolesGuard) @Roles("super_admin", "director", "hr")
  adminRooms() { return this.admin.listRooms(); }

  @Get("admin/settings")
  @UseGuards(RolesGuard) @Roles("super_admin", "director", "hr")
  adminGetSettings() { return this.admin.getSettings().then((s) => ({ enabled: s.enabled, retentionDays: s.retentionDays })); }

  @Patch("admin/settings")
  @UseGuards(RolesGuard) @Roles("super_admin")
  async adminSetSettings(@Req() req: AuthedRequest, @Body() body: { enabled?: boolean; retentionDays?: number }) {
    return this.admin.setSettings(await this.admin.actor(req.user.sub), body ?? {});
  }

  @Post("admin/purge")
  @UseGuards(RolesGuard) @Roles("super_admin")
  async adminPurge(@Req() req: AuthedRequest) {
    const actor = await this.admin.actor(req.user.sub);
    const res = await this.admin.purge();
    await this.admin.audit(actor, "purge_run_manually", null, `${res.deleted} messages, ${res.files} files`);
    return res;
  }

  @Post("admin/rooms/:roomId/wipe")
  @UseGuards(RolesGuard) @Roles("super_admin")
  async adminWipe(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number) {
    const res = await this.admin.wipeRoom(await this.admin.actor(req.user.sub), roomId);
    const { memberIds } = await this.chat.roomAudience(roomId);
    await this.gateway.emitRoomUpdated(roomId, memberIds);
    return res;
  }

  @Delete("admin/rooms/:roomId")
  @UseGuards(RolesGuard) @Roles("super_admin")
  async adminDeleteRoom(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number) {
    const { memberIds } = await this.chat.roomAudience(roomId);
    const res = await this.admin.deleteRoom(await this.admin.actor(req.user.sub), roomId);
    await this.gateway.emitRoomUpdated(roomId, memberIds);
    return res;
  }

  @Get("admin/audit")
  @UseGuards(RolesGuard) @Roles("super_admin", "director", "hr")
  adminAudit() { return this.admin.auditLog(100); }

  @Get("rooms/:roomId/messages")
  getMessages(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @Query("cursor") cursor?: string,
  ) {
    return this.chat.getMessages(req.user.sub, roomId, cursor ? Number(cursor) : undefined);
  }

  @Get("rooms/:roomId/pinned")
  getPinned(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number) {
    return this.chat.getPinnedMessages(req.user.sub, roomId);
  }

  @Post("rooms/:roomId/messages")
  async sendMessage(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @Body() body: any,
  ) {
    // Only the text/threading fields are accepted here; attachments will get their own upload path.
    const msg = await this.chat.sendMessage(req.user.sub, roomId, {
      message: body?.message,
      parentId: body?.parentId ? Number(body.parentId) : undefined,
      replyToId: body?.replyToId ? Number(body.replyToId) : undefined,
      attachmentPath: typeof body?.attachmentPath === "string" ? body.attachmentPath : undefined,
      attachmentName: typeof body?.attachmentName === "string" ? body.attachmentName : undefined,
      attachmentSize: body?.attachmentSize ? Number(body.attachmentSize) : undefined,
      mimeType: typeof body?.mimeType === "string" ? body.mimeType : undefined,
      mentionedUserIds: Array.isArray(body?.mentionedUserIds) ? body.mentionedUserIds.map(Number) : undefined,
    });
    await this.gateway.deliver(msg);
    return msg;
  }

  @Post("rooms/:roomId/read")
  markRead(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number) {
    return this.chat.markRead(req.user.sub, roomId);
  }

  /** Clear a chat. ?mode=everyone clears it for all members (group: admins only); default is me only. */
  @Post("rooms/:roomId/clear")
  async clearChat(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number, @Query("mode") mode?: string, @Query("hide") hide?: string) {
    const everyone = mode === "everyone";
    const res = await this.chat.clearChat(req.user.sub, roomId, everyone, req.user.role, hide === "1");
    if (everyone) await this.gateway.emitRoomUpdated(roomId, res.notify);
    return { ok: true, cleared: res.cleared, mode: everyone ? "everyone" : "me" };
  }

  @Post("rooms/:roomId/preferences")
  setPreference(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @Body() body: { isStarred?: boolean; isMuted?: boolean },
  ) {
    return this.chat.setRoomPreference(req.user.sub, roomId, body);
  }

  /** multipart: file + optional message, replyToId, mentionedUserIds (JSON array). */
  @Post("rooms/:roomId/files")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 25 * 1024 * 1024, files: 1 } }))
  async sendFile(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @UploadedFile() file: any,
    @Body() body: any,
  ) {
    let mentions: number[] | undefined;
    try { const p = JSON.parse(body?.mentionedUserIds ?? "[]"); if (Array.isArray(p)) mentions = p.map(Number); } catch { /* ignore */ }
    const msg = await this.chat.sendFile(req.user.sub, roomId, file, {
      message: typeof body?.message === "string" ? body.message : undefined,
      replyToId: body?.replyToId ? Number(body.replyToId) : undefined,
      mentionedUserIds: mentions,
    });
    await this.gateway.deliver(msg);
    return msg;
  }

  /** Share a file from "My Files" into this chat. */
  @Post("rooms/:roomId/share-drive-file")
  async shareDriveFile(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @Body() body: { fileId?: number; message?: string },
  ) {
    const fileId = Number(body?.fileId);
    if (!Number.isInteger(fileId) || fileId <= 0) throw new BadRequestException("fileId is required");
    const msg = await this.chat.shareDriveFile(req.user.sub, roomId, fileId, body?.message);
    await this.gateway.deliver(msg);
    return msg;
  }

  @Get("messages/:messageId/file")
  async file(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Res({ passthrough: true }) res: Response,
    @Query("download") download?: string,
  ) {
    const f = await this.chat.readAttachment(req.user.sub, messageId);
    // Only raster images / PDF / audio / video are shown inline; everything else downloads (SVG & HTML can run scripts).
    const inlineOk = /^(image\/(png|jpe?g|gif|webp)|application\/pdf|audio\/|video\/)/.test(f.mime);
    const asAttachment = download === "1" || !inlineOk;
    res.set({
      "Content-Type": inlineOk ? f.mime : "application/octet-stream",
      "Content-Disposition": `${asAttachment ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    });
    return new StreamableFile(f.buffer);
  }

  // ── group management ──
  private async groupDone(res: { note: any; notify: number[] }, roomId: number) {
    if (res.note) await this.gateway.deliver(res.note);
    await this.gateway.emitRoomUpdated(roomId, res.notify);
  }

  @Patch("rooms/:roomId")
  async rename(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number, @Body("name") name: string) {
    const res = await this.chat.renameGroup(req.user.sub, roomId, name);
    await this.groupDone(res, roomId);
    return { ok: true };
  }

  @Post("rooms/:roomId/members")
  async addMembers(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number, @Body("userIds") userIds: number[]) {
    const res = await this.chat.addMembers(req.user.sub, roomId, userIds);
    await this.groupDone(res, roomId);
    return { ok: true };
  }

  @Delete("rooms/:roomId/members/:userId")
  async removeMember(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number, @Param("userId", ParseIntPipe) userId: number) {
    const res = await this.chat.removeMember(req.user.sub, roomId, userId);
    await this.groupDone(res, roomId);
    return { ok: true };
  }

  @Post("rooms/:roomId/leave")
  async leave(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number) {
    const res = await this.chat.leaveGroup(req.user.sub, roomId);
    await this.groupDone(res, roomId);
    return { ok: true };
  }

  @Post("rooms/:roomId/admins/:userId")
  async setAdmin(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @Param("userId", ParseIntPipe) userId: number,
    @Body("admin") admin: boolean,
  ) {
    const res = await this.chat.setAdmin(req.user.sub, roomId, userId, admin !== false);
    await this.groupDone(res, roomId);
    return { ok: true };
  }

  @Get("messages/:messageId/thread")
  getThread(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
  ) {
    return this.chat.getThread(req.user.sub, messageId);
  }

  @Patch("messages/:messageId")
  async edit(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Body("message") message: string,
  ) {
    const msg = await this.chat.editMessage(req.user.sub, messageId, message);
    await this.gateway.emitUpdated(msg);
    return msg;
  }

  /** ?mode=me hides it for you only; ?mode=everyone (default) removes it for all. */
  @Delete("messages/:messageId")
  async deleteMessage(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Query("mode") mode?: string,
  ) {
    const res = await this.chat.deleteMessage(req.user.sub, messageId, req.user.role, mode === "me" ? "me" : "everyone");
    if (res.mode === "everyone" && res.message) await this.gateway.emitUpdated(res.message);
    return { ok: true, mode: res.mode, id: res.id };
  }

  @Post("messages/:messageId/react")
  async react(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Body("emoji") emoji: string,
  ) {
    const res = await this.chat.toggleReaction(req.user.sub, messageId, emoji);
    await this.gateway.emitUpdated(res.message);
    return res;
  }

  @Post("messages/:messageId/pin")
  async pin(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Body("pinned") pinned: boolean,
  ) {
    const res = await this.chat.pinMessage(req.user.sub, messageId, pinned !== false);
    await this.gateway.emitUpdated(res.message);
    // The previously pinned message (if any) just got un-pinned: tell clients about it too.
    for (const id of res.replacedIds) {
      const old = await this.chat.getMessageForBroadcast(id, req.user.sub).catch(() => null);
      if (old) await this.gateway.emitUpdated(old);
    }
    return res.message;
  }

  @Post("messages/:messageId/star")
  star(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Body("starred") starred: boolean,
  ) {
    return this.chat.starMessage(req.user.sub, messageId, starred !== false);
  }
}
