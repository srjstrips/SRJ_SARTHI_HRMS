import {
  Body, Controller, Delete, Get, Param, ParseIntPipe,
  Post, Query, Req, UseGuards,
} from "@nestjs/common";
import { ChatService } from "./chat.service";
import { ChatGateway } from "./chat.gateway";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";

@Controller("chat")
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private chat: ChatService, private gateway: ChatGateway) {}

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
  listRooms(@Req() req: AuthedRequest) {
    return this.chat.listRooms(req.user.sub);
  }

  @Get("rooms/admin")
  adminRooms(@Req() req: AuthedRequest) {
    return this.chat.adminListRooms(req.user.role);
  }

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
    });
    await this.gateway.deliver(msg);
    return msg;
  }

  @Post("rooms/:roomId/read")
  markRead(@Req() req: AuthedRequest, @Param("roomId", ParseIntPipe) roomId: number) {
    return this.chat.markRead(req.user.sub, roomId);
  }

  @Post("rooms/:roomId/preferences")
  setPreference(
    @Req() req: AuthedRequest,
    @Param("roomId", ParseIntPipe) roomId: number,
    @Body() body: { isStarred?: boolean; isMuted?: boolean },
  ) {
    return this.chat.setRoomPreference(req.user.sub, roomId, body);
  }

  @Get("messages/:messageId/thread")
  getThread(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
  ) {
    return this.chat.getThread(req.user.sub, messageId);
  }

  @Delete("messages/:messageId")
  deleteMessage(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
  ) {
    return this.chat.deleteMessage(req.user.sub, messageId, req.user.role);
  }

  @Post("messages/:messageId/react")
  react(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Body("emoji") emoji: string,
  ) {
    return this.chat.toggleReaction(req.user.sub, messageId, emoji);
  }

  @Post("messages/:messageId/pin")
  pin(
    @Req() req: AuthedRequest,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Body("pinned") pinned: boolean,
  ) {
    return this.chat.pinMessage(req.user.sub, messageId, pinned);
  }
}
