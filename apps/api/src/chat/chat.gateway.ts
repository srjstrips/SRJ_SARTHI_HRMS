import { Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  MessageBody,
  ConnectedSocket,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { ChatService } from "./chat.service";
import { PushService } from "../notifications/push.service";
import { presence } from "./presence";
import { SocketEvents } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

type AuthedSocket = Socket & { data: { user: JwtPayload } };

@WebSocketGateway({ cors: { origin: "*" } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly log = new Logger("ChatGateway");

  @WebSocketServer()
  server!: Server;

  constructor(
    private jwt: JwtService,
    private chat: ChatService,
    private push: PushService,
  ) {}

  /**
   * Single delivery path for new messages (used by both REST and socket sends):
   * live event to every member's personal room + push to members who are offline/muted-excluded.
   */
  async deliver(msg: { id: number; roomId: number; message: string | null; sender: { id: number; name: string }; messageType?: string; attachmentName?: string | null; isSystem?: boolean; mentions?: { mentionedId: number }[] }) {
    try {
      const { memberIds, mutedIds } = await this.chat.roomAudience(msg.roomId);
      this.server.to(memberIds.map((id) => `u:${id}`)).emit(SocketEvents.MESSAGE_NEW, msg);
      if (msg.isSystem) return; // group notices: live only, no push
      const mentioned = new Set((msg.mentions ?? []).map((m) => m.mentionedId));
      // A mention pushes even when the group is muted.
      const targets = memberIds.filter((id) => id !== msg.sender.id && (!mutedIds.has(id) || mentioned.has(id)) && !presence.has(id));
      if (targets.length) {
        const title = await this.chat.roomTitleFor(msg.roomId, msg.sender.name);
        const text = msg.message ? (msg.message.length > 100 ? msg.message.slice(0, 100) + "…" : msg.message) : `📎 ${msg.attachmentName ?? "Sent an attachment"}`;
        const body = mentioned.size ? `(mentioned) ${text}` : text;
        this.push.sendToUsers(targets, { title, body, data: { type: "chat", roomId: String(msg.roomId) } }).catch(() => {});
      }
    } catch (e) {
      this.log.warn(`deliver failed: ${(e as Error).message}`);
    }
  }

  /** Group membership / name / admin changed: clients refresh their room list (also tells removed members). */
  async emitRoomUpdated(roomId: number, userIds: number[]) {
    try {
      this.server.to(userIds.map((id) => `u:${id}`)).emit(SocketEvents.ROOM_UPDATED, { roomId });
    } catch (e) {
      this.log.warn(`emitRoomUpdated failed: ${(e as Error).message}`);
    }
  }

  /** Tell every member that a message changed (edit, delete-for-everyone, reaction, pin). */
  async emitUpdated(msg: { roomId: number }) {
    try {
      const { memberIds } = await this.chat.roomAudience(msg.roomId);
      this.server.to(memberIds.map((id) => `u:${id}`)).emit(SocketEvents.MESSAGE_UPDATED, msg);
    } catch (e) {
      this.log.warn(`emitUpdated failed: ${(e as Error).message}`);
    }
  }

  async handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (client.handshake.headers.authorization as string | undefined)?.replace(/^Bearer /, "");
    if (!token) return client.disconnect(true);
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
      (client as AuthedSocket).data.user = payload;
      presence.add(payload.sub, client.id);
      this.chat.touch(payload.sub, true);
      // Personal room used for direct events (calls, invites)
      client.join(`u:${payload.sub}`);
      this.server.emit(SocketEvents.PRESENCE, { userId: payload.sub, online: true });
      this.log.log(`connected u${payload.sub} socket=${client.id}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const user = (client as AuthedSocket).data?.user;
    if (!user) return;
    if (presence.remove(user.sub, client.id)) {
      this.chat.touch(user.sub, true);
      this.server.emit(SocketEvents.PRESENCE, { userId: user.sub, online: false, lastSeenAt: new Date().toISOString() });
    }
  }

  // --- rooms ----------------------------------------------------------

  @SubscribeMessage(SocketEvents.JOIN_ROOM)
  async onJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: number },
  ) {
    await this.chat.verifyMember(client.data.user.sub, body.roomId);
    client.join(`r:${body.roomId}`);
    return { ok: true };
  }

  @SubscribeMessage(SocketEvents.LEAVE_ROOM)
  onLeave(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: number },
  ) {
    client.leave(`r:${body.roomId}`);
    return { ok: true };
  }

  // --- messaging ------------------------------------------------------

  @SubscribeMessage(SocketEvents.MESSAGE)
  async onMessage(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    body: {
      roomId: number;
      message?: string;
      attachmentKey?: string;
      attachmentName?: string;
    },
  ) {
    try {
      const msg = await this.chat.sendMessage(client.data.user.sub, Number(body?.roomId), {
        message: body?.message,
        attachmentPath: (body as any)?.attachmentPath,
        attachmentName: (body as any)?.attachmentName,
        attachmentSize: (body as any)?.attachmentSize,
        mimeType: (body as any)?.mimeType,
        mentionedUserIds: (body as any)?.mentionedUserIds,
      });
      await this.deliver(msg);
      return msg;
    } catch (e) {
      return { error: (e as Error).message || "Could not send message" };
    }
  }

  @SubscribeMessage(SocketEvents.TYPING)
  async onTyping(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: number; isTyping: boolean },
  ) {
    try {
      const me = client.data.user.sub;
      const { memberIds } = await this.chat.roomAudience(Number(body.roomId));
      if (!memberIds.includes(me)) return;
      this.server.to(memberIds.filter((id) => id !== me).map((id) => `u:${id}`)).emit(SocketEvents.TYPING, {
        roomId: body.roomId,
        userId: me,
        isTyping: !!body.isTyping,
      });
    } catch { /* ignore */ }
  }

  @SubscribeMessage(SocketEvents.READ)
  async onRead(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: number },
  ) {
    try {
      const me = client.data.user.sub;
      await this.chat.markRead(me, Number(body.roomId));
      const { memberIds } = await this.chat.roomAudience(Number(body.roomId));
      this.server.to(memberIds.filter((id) => id !== me).map((id) => `u:${id}`)).emit(SocketEvents.READ, {
        roomId: body.roomId,
        userId: me,
        at: new Date().toISOString(),
      });
      return { ok: true };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }

  // --- WebRTC signaling ----------------------------------------------
  // Pure relay — server never touches media; clients exchange SDP + ICE.

  @SubscribeMessage(SocketEvents.CALL_INVITE)
  onInvite(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { toUserId: number; callId: string; media: "audio" | "video" },
  ) {
    this.server.to(`u:${body.toUserId}`).emit(SocketEvents.CALL_INVITE, {
      ...body,
      fromUserId: client.data.user.sub,
      fromName: client.data.user.username,
    });
  }

  @SubscribeMessage(SocketEvents.CALL_ACCEPT)
  onAccept(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { toUserId: number; callId: string },
  ) {
    this.server.to(`u:${body.toUserId}`).emit(SocketEvents.CALL_ACCEPT, {
      ...body,
      fromUserId: client.data.user.sub,
    });
  }

  @SubscribeMessage(SocketEvents.CALL_REJECT)
  onReject(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { toUserId: number; callId: string },
  ) {
    this.server.to(`u:${body.toUserId}`).emit(SocketEvents.CALL_REJECT, {
      ...body,
      fromUserId: client.data.user.sub,
    });
  }

  @SubscribeMessage(SocketEvents.CALL_END)
  onEnd(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { toUserId: number; callId: string },
  ) {
    this.server.to(`u:${body.toUserId}`).emit(SocketEvents.CALL_END, {
      ...body,
      fromUserId: client.data.user.sub,
    });
  }

  @SubscribeMessage(SocketEvents.CALL_SDP)
  onSdp(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { toUserId: number; callId: string; sdp: unknown },
  ) {
    this.server.to(`u:${body.toUserId}`).emit(SocketEvents.CALL_SDP, {
      ...body,
      fromUserId: client.data.user.sub,
    });
  }

  @SubscribeMessage(SocketEvents.CALL_ICE)
  onIce(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { toUserId: number; callId: string; candidate: unknown },
  ) {
    this.server.to(`u:${body.toUserId}`).emit(SocketEvents.CALL_ICE, {
      ...body,
      fromUserId: client.data.user.sub,
    });
  }
}
