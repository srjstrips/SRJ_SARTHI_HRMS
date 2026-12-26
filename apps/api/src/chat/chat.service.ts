import {
  BadRequestException,
  Injectable,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { ChatMessageType } from "@prisma/client";
import { isOnline } from "./presence";
import { ChatAdminService } from "./chat.admin";
import { mkdir, writeFile, readFile } from "fs/promises";
import * as path from "path";
import { randomBytes } from "crypto";

const MAX_FILE = 25 * 1024 * 1024;
const BLOCKED_MIME = /^application\/(x-msdownload|x-msdos-program|x-dosexec|x-executable|x-sh|x-bat|x-msi|java-archive|vnd\.microsoft\.portable-executable)$/;
const BLOCKED_EXT = /\.(exe|msi|bat|cmd|com|scr|sh|ps1|vbs|js|jar|apk|dll)$/i;
const uploadRoot = () => path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));

const EDIT_WINDOW_MS = 10 * 60 * 1000;
const lastTouch = new Map<number, number>();
const sendLog = new Map<number, number[]>();

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService, private admin: ChatAdminService) {}

  // ─── Presence ────────────────────────────────────────────────────────────────

  /** Record "last seen". Throttled to one write per minute per user unless forced. */
  async touch(userId: number, force = false) {
    const now = Date.now();
    if (!force && now - (lastTouch.get(userId) ?? 0) < 60_000) return;
    lastTouch.set(userId, now);
    await this.prisma.user.update({ where: { id: userId }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }

  // ─── Message shape ───────────────────────────────────────────────────────────

  private include(userId: number) {
    return {
      sender: { select: { id: true, name: true } },
      reactions: { include: { user: { select: { id: true, name: true } } } },
      replyTo: { select: { id: true, message: true, deleted: true, sender: { select: { id: true, name: true } } } },
      stars: { where: { userId }, select: { userId: true } },
      mentions: { select: { mentionedId: true } },
      _count: { select: { replies: true } },
    };
  }

  /** What clients receive: starred flag for this viewer; text of deleted messages is never sent. */
  private shape(m: any) {
    const { stars, replyTo, ...rest } = m;
    return {
      ...rest,
      message: m.deleted ? null : m.message,
      attachmentPath: m.deleted ? null : m.attachmentPath,
      starred: Array.isArray(stars) && stars.length > 0,
      replyTo: replyTo ? { ...replyTo, message: replyTo.deleted ? null : replyTo.message } : null,
    };
  }

  async getMessageForBroadcast(messageId: number, viewerId: number) {
    return this.loadShaped(messageId, viewerId);
  }

  private async loadShaped(messageId: number, viewerId: number) {
    const m = await this.prisma.chatMessage.findUnique({ where: { id: messageId }, include: this.include(viewerId) });
    if (!m) throw new NotFoundException("Message not found");
    return this.shape(m);
  }

  // ─── Rooms ───────────────────────────────────────────────────────────────────

  /** Basic directory (id + name only) so any employee can start a chat. */
  async contacts(userId: number) {
    return this.prisma.user.findMany({
      where: { status: "active", NOT: { id: userId } },
      select: { id: true, name: true, designation: true },
      orderBy: { name: "asc" },
      take: 1000,
    });
  }

  async createDM(userAId: number, userBId: number) {
    if (!Number.isInteger(userBId) || userBId <= 0 || userBId === userAId) {
      throw new BadRequestException("Pick another employee to chat with");
    }
    const target = await this.prisma.user.findFirst({ where: { id: userBId, status: "active" }, select: { id: true } });
    if (!target) throw new BadRequestException("Employee not found");
    // Check if DM already exists
    const existing = await this.prisma.chatRoom.findFirst({
      where: {
        isGroup: false,
        members: { every: { userId: { in: [userAId, userBId] } } },
      },
      include: { members: true },
    });
    if (existing && existing.members.length === 2) {
      await this.prisma.userChatPreference.updateMany({ where: { userId: userAId, roomId: existing.id }, data: { isHidden: false } });
      return existing;
    }

    return this.prisma.chatRoom.create({
      data: {
        isGroup: false,
        createdById: userAId,
        members: { create: [{ userId: userAId }, { userId: userBId }] },
      },
      include: { members: { include: { user: { select: { id: true, name: true } } } } },
    });
  }

  async createGroup(creatorId: number, name: string, memberIds: number[]) {
    const groupName = (name ?? "").trim();
    if (!groupName) throw new BadRequestException("Group name is required");
    if (groupName.length > 100) throw new BadRequestException("Group name is too long (max 100 characters)");
    if (!Array.isArray(memberIds) || memberIds.length === 0 || !memberIds.every((n) => Number.isInteger(n) && n > 0)) {
      throw new BadRequestException("Pick at least one member");
    }
    const wanted = Array.from(new Set(memberIds.filter((id) => id !== creatorId)));
    if (wanted.length === 0) throw new BadRequestException("Pick at least one other member");
    if (wanted.length > 200) throw new BadRequestException("Too many members (max 200)");
    const found = await this.prisma.user.findMany({ where: { id: { in: wanted }, status: "active" }, select: { id: true } });
    if (found.length !== wanted.length) throw new BadRequestException("One or more selected people were not found");
    const allMembers = [creatorId, ...wanted];
    return this.prisma.chatRoom.create({
      data: {
        name: groupName,
        isGroup: true,
        createdById: creatorId,
        members: { create: allMembers.map((uid) => ({ userId: uid, isAdmin: uid === creatorId })) },
      },
      include: { members: { include: { user: { select: { id: true, name: true } } } } },
    });
  }

  async listRooms(userId: number) {
    const rooms = await this.prisma.chatRoom.findMany({
      where: { members: { some: { userId } } },
      include: {
        members: { include: { user: { select: { id: true, name: true, profilePicture: true, lastSeenAt: true } } } },
        messages: {
          where: { deleted: false, parentId: null, hides: { none: { userId } } },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { sender: { select: { id: true, name: true } } },
        },
      },
    });
    // Unread = messages from others newer than my lastReadAt.
    const unread = await Promise.all(
      rooms.map((r) => {
        const mine = r.members.find((m) => m.userId === userId);
        return this.prisma.chatMessage.count({
          where: {
            roomId: r.id,
            deleted: false,
            parentId: null,
            senderId: { not: userId },
            ...(mine?.lastReadAt ? { createdAt: { gt: mine.lastReadAt } } : {}),
          },
        });
      }),
    );
    const prefs = await this.prisma.userChatPreference.findMany({ where: { userId, roomId: { in: rooms.map((r) => r.id) } } });
    // Flatten to the shape both clients expect; newest activity first.
    const out = rooms.map((r, i) => {
      const pref = prefs.find((p) => p.roomId === r.id);
      const other = r.isGroup ? null : r.members.find((m) => m.userId !== userId)?.user;
      return {
      id: r.id,
      name: r.name,
      isGroup: r.isGroup,
      members: r.members.map((m) => ({ id: m.user.id, name: m.user.name, isAdmin: m.isAdmin })),
      isAdmin: r.members.find((m) => m.userId === userId)?.isAdmin ?? false,
      isMuted: pref?.isMuted ?? false,
      isStarred: pref?.isStarred ?? false,
      peer: other ? { id: other.id, online: isOnline(other.id, other.lastSeenAt), lastSeenAt: other.lastSeenAt } : null,
      unreadCount: unread[i],
      lastMessage: r.messages[0]
        ? {
            id: r.messages[0].id,
            message: r.messages[0].message ?? (r.messages[0].attachmentName ? `📎 ${r.messages[0].attachmentName}` : null),
            createdAt: r.messages[0].createdAt,
            senderId: r.messages[0].sender.id,
            senderName: r.messages[0].sender.name,
          }
        : null,
      _t: (r.messages[0]?.createdAt ?? r.createdAt).getTime(),
      };
    });
    out.sort((a, b) => b._t - a._t);
    const hidden = new Set(prefs.filter((p) => p.isHidden).map((p) => p.roomId));
    return out.filter((r) => !hidden.has(r.id)).map(({ _t, ...rest }) => rest);
  }

  // ─── Messages ────────────────────────────────────────────────────────────────

  async sendMessage(senderId: number, roomId: number, dto: {
    message?: string;
    messageType?: ChatMessageType;
    attachmentPath?: string;
    attachmentName?: string;
    attachmentSize?: number;
    mimeType?: string;
    parentId?: number;
    replyToId?: number;
    mentionedUserIds?: number[];
  }) {
    await this.assertMember(senderId, roomId);
    await this.admin.assertEnabled();
    this.rateLimit(senderId);

    const text = typeof dto.message === "string" ? dto.message.trim() : "";
    if (!text && !dto.attachmentPath) throw new BadRequestException("Message cannot be empty");
    let type: ChatMessageType = "text";
    if (dto.attachmentPath) {
      // The file must be one this user uploaded through the chat upload endpoint.
      if (!dto.attachmentPath.startsWith("chat/") || !dto.attachmentPath.includes(`/u${senderId}/`) || dto.attachmentPath.includes("..")) {
        throw new BadRequestException("Invalid attachment");
      }
      const mime = (dto.mimeType ?? "").toLowerCase();
      type = mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "file";
      const size = Number(dto.attachmentSize);
      if (!Number.isFinite(size) || size <= 0 || size > 25 * 1024 * 1024) throw new BadRequestException("Attachment too large (max 25 MB)");
    }
    let mentionIds: number[] = [];
    if (Array.isArray(dto.mentionedUserIds) && dto.mentionedUserIds.length) {
      const wanted = Array.from(new Set(dto.mentionedUserIds.filter((n) => Number.isInteger(n) && n > 0 && n !== senderId))).slice(0, 50);
      const ok = await this.prisma.chatRoomMember.findMany({ where: { roomId, userId: { in: wanted } }, select: { userId: true } });
      mentionIds = ok.map((m) => m.userId);
    }
    if (text.length > 4000) throw new BadRequestException("Message is too long (max 4000 characters)");
    if (dto.parentId) {
      const parent = await this.prisma.chatMessage.findUnique({ where: { id: dto.parentId }, select: { roomId: true } });
      if (!parent || parent.roomId !== roomId) throw new BadRequestException("Reply target not found in this chat");
    }

    // A chat I deleted from my list comes back for everyone when a new message arrives.
    await this.prisma.userChatPreference.updateMany({ where: { roomId, isHidden: true }, data: { isHidden: false } });

    if (dto.replyToId) {
      const quoted = await this.prisma.chatMessage.findUnique({ where: { id: dto.replyToId }, select: { roomId: true } });
      if (!quoted || quoted.roomId !== roomId) throw new BadRequestException("The message you are replying to was not found");
    }

    const msg = await this.prisma.chatMessage.create({
      data: {
        roomId,
        replyToId: dto.replyToId,
        senderId,
        message: text || undefined,
        messageType: type,
        attachmentPath: dto.attachmentPath,
        attachmentName: dto.attachmentName ? String(dto.attachmentName).slice(0, 255) : undefined,
        attachmentSize: dto.attachmentPath ? Number(dto.attachmentSize) : undefined,
        mimeType: dto.mimeType ? String(dto.mimeType).slice(0, 200) : undefined,
        parentId: dto.parentId,
        mentions: mentionIds.length ? { create: mentionIds.map((uid) => ({ mentionedId: uid })) } : undefined,
      },
      include: this.include(senderId),
    });

    // Update lastReadAt for sender
    await this.prisma.chatRoomMember.update({
      where: { roomId_userId: { roomId, userId: senderId } },
      data: { lastReadAt: new Date() },
    });
    this.touch(senderId);

    return this.shape(msg);
  }

  /** Max 20 messages per 10 seconds per user. */
  private rateLimit(userId: number) {
    const now = Date.now();
    const hits = (sendLog.get(userId) ?? []).filter((t) => now - t < 10_000);
    if (hits.length >= 20) throw new BadRequestException("You are sending too fast — please slow down");
    hits.push(now);
    sendLog.set(userId, hits);
  }

  async getMessages(userId: number, roomId: number, cursor?: number, limit = 50) {
    await this.assertMember(userId, roomId);
    this.touch(userId);
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        roomId,
        parentId: null, // top-level only; threads are fetched via getThread
        hides: { none: { userId } }, // "delete for me"
        ...(cursor ? { id: { lt: cursor } } : {}),
      },
      include: this.include(userId),
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    // Deleted-for-everyone messages stay in the list as a "message deleted" placeholder (text never sent).
    return rows.map((m) => this.shape(m));
  }

  async getThread(userId: number, messageId: number) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException();
    await this.assertMember(userId, msg.roomId);
    return this.prisma.chatMessage.findMany({
      where: { parentId: messageId, deleted: false },
      include: {
        sender: { select: { id: true, name: true } },
        reactions: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  /**
   * mode "me": hide it from my view only. mode "everyone": sender (or admin/HR) removes it for all;
   * the text is no longer sent to any client afterwards.
   */
  async deleteMessage(userId: number, messageId: number, userRole: string, mode: "me" | "everyone" = "everyone") {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException();
    if (mode === "me") {
      await this.assertMember(userId, msg.roomId);
      await this.prisma.chatMessageHide.upsert({
        where: { messageId_userId: { messageId, userId } },
        create: { messageId, userId },
        update: {},
      });
      return { ok: true, mode, id: messageId, roomId: msg.roomId, message: null as any };
    }
    if (msg.senderId !== userId && !["super_admin", "hr"].includes(userRole)) {
      throw new ForbiddenException("You can only delete your own messages");
    }
    await this.prisma.$transaction([
      this.prisma.chatMessage.update({ where: { id: messageId }, data: { deleted: true, isPinned: false } }),
      this.prisma.chatStarredMessage.deleteMany({ where: { messageId } }),
    ]);
    return { ok: true, mode, id: messageId, roomId: msg.roomId, message: await this.loadShaped(messageId, userId) };
  }

  /** Edit your own text message within 10 minutes of sending it. */
  async editMessage(userId: number, messageId: number, text: unknown) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException("Message not found");
    await this.assertMember(userId, msg.roomId);
    if (msg.senderId !== userId) throw new ForbiddenException("You can only edit your own messages");
    if (msg.deleted) throw new BadRequestException("This message was deleted");
    if (msg.attachmentPath) throw new BadRequestException("Only text messages can be edited");
    if (Date.now() - msg.createdAt.getTime() > EDIT_WINDOW_MS) {
      throw new BadRequestException("You can edit a message only within 10 minutes of sending it");
    }
    const clean = typeof text === "string" ? text.trim() : "";
    if (!clean) throw new BadRequestException("Message cannot be empty");
    if (clean.length > 4000) throw new BadRequestException("Message is too long (max 4000 characters)");
    await this.prisma.chatMessage.update({ where: { id: messageId }, data: { message: clean, isEdited: true, editedAt: new Date() } });
    return this.loadShaped(messageId, userId);
  }

  // ─── Reactions ───────────────────────────────────────────────────────────────

  async toggleReaction(userId: number, messageId: number, emoji: string) {
    const clean = typeof emoji === "string" ? emoji.trim() : "";
    if (!clean || clean.length > 16) throw new BadRequestException("Invalid reaction");
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId }, select: { roomId: true, deleted: true } });
    if (!msg) throw new NotFoundException("Message not found");
    await this.assertMember(userId, msg.roomId);
    if (msg.deleted) throw new BadRequestException("This message was deleted");
    const existing = await this.prisma.chatReaction.findUnique({
      where: { messageId_userId_emoji: { messageId, userId, emoji: clean } },
    });
    if (existing) {
      await this.prisma.chatReaction.delete({ where: { messageId_userId_emoji: { messageId, userId, emoji: clean } } });
    } else {
      await this.prisma.chatReaction.create({ data: { messageId, userId, emoji: clean } });
    }
    return { reacted: !existing, emoji: clean, message: await this.loadShaped(messageId, userId) };
  }

  // ─── Pin ─────────────────────────────────────────────────────────────────────

  /** One pinned message per chat: pinning a new one replaces the old one. */
  async pinMessage(userId: number, messageId: number, pinned: boolean) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException();
    await this.assertMember(userId, msg.roomId);
    if (msg.deleted) throw new BadRequestException("This message was deleted");
    const replaced = pinned
      ? (await this.prisma.chatMessage.findMany({ where: { roomId: msg.roomId, isPinned: true, id: { not: messageId } }, select: { id: true } })).map((m) => m.id)
      : [];
    await this.prisma.$transaction([
      ...(pinned ? [this.prisma.chatMessage.updateMany({ where: { roomId: msg.roomId, isPinned: true, id: { not: messageId } }, data: { isPinned: false } })] : []),
      this.prisma.chatMessage.update({ where: { id: messageId }, data: { isPinned: !!pinned } }),
    ]);
    return { message: await this.loadShaped(messageId, userId), replacedIds: replaced };
  }

  async getPinnedMessages(userId: number, roomId: number) {
    await this.assertMember(userId, roomId);
    const rows = await this.prisma.chatMessage.findMany({
      where: { roomId, isPinned: true, deleted: false, hides: { none: { userId } } },
      include: this.include(userId),
      take: 1,
    });
    return rows.map((m) => this.shape(m));
  }

  // ─── Star (personal bookmarks) ───────────────────────────────────────────────

  async starMessage(userId: number, messageId: number, starred: boolean) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId }, select: { roomId: true, deleted: true } });
    if (!msg) throw new NotFoundException();
    await this.assertMember(userId, msg.roomId);
    if (starred) {
      if (msg.deleted) throw new BadRequestException("This message was deleted");
      await this.prisma.chatStarredMessage.upsert({
        where: { messageId_userId: { messageId, userId } },
        create: { messageId, userId },
        update: {},
      });
    } else {
      await this.prisma.chatStarredMessage.deleteMany({ where: { messageId, userId } });
    }
    return { messageId, starred: !!starred };
  }

  async listStarred(userId: number) {
    const rows = await this.prisma.chatStarredMessage.findMany({
      where: { userId, message: { deleted: false, room: { members: { some: { userId } } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { message: { select: { id: true, message: true, createdAt: true, roomId: true, sender: { select: { id: true, name: true } } } } },
    });
    return rows.map((r) => r.message);
  }

  // ─── Star / Mute (per user preferences) ─────────────────────────────────────

  async setRoomPreference(userId: number, roomId: number, prefs: { isStarred?: boolean; isMuted?: boolean }) {
    await this.assertMember(userId, roomId);
    const data: { isStarred?: boolean; isMuted?: boolean } = {};
    if (typeof prefs?.isStarred === "boolean") data.isStarred = prefs.isStarred;
    if (typeof prefs?.isMuted === "boolean") data.isMuted = prefs.isMuted;
    return this.prisma.userChatPreference.upsert({
      where: { userId_roomId: { userId, roomId } },
      create: { userId, roomId, ...data },
      update: data,
    });
  }

  // ─── Mark read ───────────────────────────────────────────────────────────────

  async markRead(userId: number, roomId: number) {
    await this.assertMember(userId, roomId);
    return this.prisma.chatRoomMember.update({
      where: { roomId_userId: { roomId, userId } },
      data: { lastReadAt: new Date() },
    });
  }

  /**
   * Clear a chat. Default: hide every message for me only. `everyone`: hide them for every member
   * (DM: either person; group: group admins, HR or super admin only). Returns who must refresh.
   */
  async clearChat(userId: number, roomId: number, everyone = false, role = "", hide = false) {
    await this.assertMember(userId, roomId);
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId }, include: { members: true } });
    if (!room) throw new NotFoundException("Chat not found");
    if (everyone && room.isGroup) {
      const me = room.members.find((m) => m.userId === userId);
      if (!me?.isAdmin && !["super_admin", "hr"].includes(role)) {
        throw new ForbiddenException("Only group admins can clear a group chat for everyone");
      }
    }
    const targets = everyone ? room.members.map((m) => m.userId) : [userId];
    const msgs = await this.prisma.chatMessage.findMany({ where: { roomId }, select: { id: true } });
    if (msgs.length) {
      await this.prisma.chatMessageHide.createMany({
        data: targets.flatMap((uid) => msgs.map((m) => ({ messageId: m.id, userId: uid }))),
        skipDuplicates: true,
      });
    }
    await this.prisma.chatRoomMember.updateMany({ where: { roomId, userId: { in: targets } }, data: { lastReadAt: new Date() } });
    if (hide) {
      await this.prisma.userChatPreference.upsert({
        where: { userId_roomId: { userId, roomId } },
        create: { userId, roomId, isHidden: true },
        update: { isHidden: true },
      });
    }
    return { ok: true, cleared: msgs.length, notify: targets };
  }

  // ─── Attachments ─────────────────────────────────────────────────────────────

  /** Save an uploaded file to disk, then post it as a message (one request, one delivery path). */
  async sendFile(
    senderId: number, roomId: number,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined,
    extra: { message?: string; replyToId?: number; mentionedUserIds?: number[] },
  ) {
    await this.assertMember(senderId, roomId);
    if (!file || !file.buffer?.length) throw new BadRequestException("No file received");
    if (file.size > MAX_FILE) throw new BadRequestException("File too large (max 25 MB)");
    const mime = (file.mimetype || "application/octet-stream").toLowerCase();
    const name = (file.originalname || "file").replace(/[\u0000-\u001f\\/]/g, "_").slice(-150);
    if (BLOCKED_MIME.test(mime) || BLOCKED_EXT.test(name)) throw new BadRequestException("This file type is not allowed");
    const safe = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const key = `chat/${new Date().toISOString().slice(0, 10)}/u${senderId}/${randomBytes(8).toString("hex")}_${safe}`;
    const full = path.join(uploadRoot(), key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, file.buffer);
    try {
      return await this.sendMessage(senderId, roomId, {
        ...extra, attachmentPath: key, attachmentName: name, attachmentSize: file.size, mimeType: mime,
      });
    } catch (e) {
      await import("fs/promises").then((fs) => fs.unlink(full)).catch(() => {});
      throw e;
    }
  }

  /** Send one of my "My Files" documents into a chat (copies the bytes, so deleting the original later is safe). */
  async shareDriveFile(userId: number, roomId: number, driveFileId: number, message?: string) {
    await this.assertMember(userId, roomId);
    const f = await this.prisma.driveFile.findUnique({ where: { id: driveFileId } });
    if (!f || f.ownerId !== userId) throw new NotFoundException("File not found in your files");
    const full = path.join(uploadRoot(), "drive", String(f.ownerId), f.storageName);
    let buffer: Buffer;
    try { buffer = await readFile(full); } catch { throw new NotFoundException("File is no longer available"); }
    return this.sendFile(
      userId, roomId,
      { originalname: f.name, mimetype: f.mime, size: buffer.length, buffer },
      { message: typeof message === "string" && message.trim() ? message.trim().slice(0, 1000) : undefined },
    );
  }

  /** File bytes for a chat attachment — only room members, never for deleted/hidden messages. */
  async readAttachment(userId: number, messageId: number) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException("Message not found");
    await this.assertMember(userId, msg.roomId);
    if (msg.deleted || !msg.attachmentPath) throw new NotFoundException("No attachment");
    const hidden = await this.prisma.chatMessageHide.findUnique({ where: { messageId_userId: { messageId, userId } } });
    if (hidden) throw new NotFoundException("No attachment");
    const full = path.join(uploadRoot(), msg.attachmentPath);
    if (!full.startsWith(uploadRoot())) throw new NotFoundException("No attachment");
    try {
      return { buffer: await readFile(full), name: msg.attachmentName ?? "file", mime: msg.mimeType ?? "application/octet-stream" };
    } catch {
      throw new NotFoundException("File is no longer available");
    }
  }

  // ─── Group management ────────────────────────────────────────────────────────

  private async groupAsAdmin(userId: number, roomId: number) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId }, include: { members: true } });
    if (!room || !room.isGroup) throw new NotFoundException("Group not found");
    const me = room.members.find((m) => m.userId === userId);
    if (!me) throw new ForbiddenException("Not a room member");
    return { room, me };
  }

  private async systemNote(roomId: number, actorId: number, text: string) {
    const m = await this.prisma.chatMessage.create({
      data: { roomId, senderId: actorId, message: text, isSystem: true },
      include: this.include(actorId),
    });
    return this.shape(m);
  }

  private async nameOf(id: number) {
    return (await this.prisma.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? "Someone";
  }

  async renameGroup(userId: number, roomId: number, name: unknown) {
    const { me } = await this.groupAsAdmin(userId, roomId);
    if (!me.isAdmin) throw new ForbiddenException("Only group admins can rename the group");
    const clean = typeof name === "string" ? name.trim() : "";
    if (!clean) throw new BadRequestException("Group name is required");
    if (clean.length > 100) throw new BadRequestException("Group name is too long (max 100 characters)");
    await this.prisma.chatRoom.update({ where: { id: roomId }, data: { name: clean } });
    return { note: await this.systemNote(roomId, userId, `${await this.nameOf(userId)} renamed the group to "${clean}"`), notify: await this.memberIds(roomId) };
  }

  async addMembers(userId: number, roomId: number, userIds: unknown) {
    const { room, me } = await this.groupAsAdmin(userId, roomId);
    if (!me.isAdmin) throw new ForbiddenException("Only group admins can add members");
    if (!Array.isArray(userIds) || !userIds.length || !userIds.every((n) => Number.isInteger(n) && n > 0)) throw new BadRequestException("Pick at least one member");
    const have = new Set(room.members.map((m) => m.userId));
    const wanted = Array.from(new Set(userIds as number[])).filter((id) => !have.has(id));
    if (!wanted.length) throw new BadRequestException("Already in the group");
    if (have.size + wanted.length > 200) throw new BadRequestException("Too many members (max 200)");
    const found = await this.prisma.user.findMany({ where: { id: { in: wanted }, status: "active" }, select: { id: true, name: true } });
    if (found.length !== wanted.length) throw new BadRequestException("One or more selected people were not found");
    await this.prisma.chatRoomMember.createMany({ data: found.map((u) => ({ roomId, userId: u.id })) });
    const note = await this.systemNote(roomId, userId, `${await this.nameOf(userId)} added ${found.map((u) => u.name).join(", ")}`);
    return { note, notify: await this.memberIds(roomId) };
  }

  async removeMember(userId: number, roomId: number, targetId: number) {
    const { room, me } = await this.groupAsAdmin(userId, roomId);
    if (!me.isAdmin) throw new ForbiddenException("Only group admins can remove members");
    if (targetId === userId) throw new BadRequestException("Use Leave group to leave");
    const target = room.members.find((m) => m.userId === targetId);
    if (!target) throw new NotFoundException("Not in this group");
    const before = await this.memberIds(roomId);
    await this.prisma.chatRoomMember.delete({ where: { roomId_userId: { roomId, userId: targetId } } });
    return { note: await this.systemNote(roomId, userId, `${await this.nameOf(userId)} removed ${await this.nameOf(targetId)}`), notify: before };
  }

  async leaveGroup(userId: number, roomId: number) {
    const { room, me } = await this.groupAsAdmin(userId, roomId);
    const before = room.members.map((m) => m.userId);
    await this.prisma.chatRoomMember.delete({ where: { roomId_userId: { roomId, userId } } });
    const rest = room.members.filter((m) => m.userId !== userId);
    // Never leave a group without an admin: oldest remaining member takes over.
    if (me.isAdmin && rest.length && !rest.some((m) => m.isAdmin)) {
      const next = [...rest].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())[0];
      await this.prisma.chatRoomMember.update({ where: { roomId_userId: { roomId, userId: next.userId } }, data: { isAdmin: true } });
    }
    const note = rest.length ? await this.systemNote(roomId, userId, `${await this.nameOf(userId)} left`) : null;
    return { note, notify: before };
  }

  async setAdmin(userId: number, roomId: number, targetId: number, admin: boolean) {
    const { room, me } = await this.groupAsAdmin(userId, roomId);
    if (!me.isAdmin) throw new ForbiddenException("Only group admins can change admins");
    const target = room.members.find((m) => m.userId === targetId);
    if (!target) throw new NotFoundException("Not in this group");
    if (!admin && target.isAdmin && room.members.filter((m) => m.isAdmin).length <= 1) {
      throw new BadRequestException("A group needs at least one admin");
    }
    await this.prisma.chatRoomMember.update({ where: { roomId_userId: { roomId, userId: targetId } }, data: { isAdmin: !!admin } });
    const who = await this.nameOf(targetId);
    return { note: await this.systemNote(roomId, userId, admin ? `${who} is now a group admin` : `${who} is no longer a group admin`), notify: await this.memberIds(roomId) };
  }

  private async memberIds(roomId: number) {
    return (await this.prisma.chatRoomMember.findMany({ where: { roomId }, select: { userId: true } })).map((m) => m.userId);
  }

  /** Everyone in the room, with their mute preference — used for live delivery and push. */
  async roomAudience(roomId: number) {
    const [members, prefs] = await Promise.all([
      this.prisma.chatRoomMember.findMany({ where: { roomId }, select: { userId: true } }),
      this.prisma.userChatPreference.findMany({ where: { roomId, isMuted: true }, select: { userId: true } }),
    ]);
    return { memberIds: members.map((m) => m.userId), mutedIds: new Set(prefs.map((p) => p.userId)) };
  }

  async roomTitleFor(roomId: number, senderName: string) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId }, select: { name: true, isGroup: true } });
    return room?.isGroup && room.name ? `${room.name} · ${senderName}` : senderName;
  }

  async verifyMember(userId: number, roomId: number) {
    return this.assertMember(userId, roomId);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async assertMember(userId: number, roomId: number) {
    const member = await this.prisma.chatRoomMember.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (!member) throw new ForbiddenException("Not a room member");
  }
}
