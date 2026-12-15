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
import { SocketEvents } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

type AuthedSocket = Socket & { data: { user: JwtPayload } };

const online = new Map<number, Set<string>>();

@WebSocketGateway({ cors: { origin: "*" } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly log = new Logger("ChatGateway");

  @WebSocketServer()
  server!: Server;

  constructor(
    private jwt: JwtService,
    private chat: ChatService,
  ) {}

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
      const set = online.get(payload.sub) ?? new Set<string>();
      set.add(client.id);
      online.set(payload.sub, set);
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
    const set = online.get(user.sub);
    if (set) {
      set.delete(client.id);
      if (set.size === 0) {
        online.delete(user.sub);
        this.server.emit(SocketEvents.PRESENCE, { userId: user.sub, online: false });
      }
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
    const msg = await this.chat.sendMessage(client.data.user.sub, body.roomId, body);
    this.server.to(`r:${body.roomId}`).emit(SocketEvents.MESSAGE_NEW, msg);
    return msg;
  }

  @SubscribeMessage(SocketEvents.TYPING)
  onTyping(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: number; isTyping: boolean },
  ) {
    client.to(`r:${body.roomId}`).emit(SocketEvents.TYPING, {
      roomId: body.roomId,
      userId: client.data.user.sub,
      isTyping: body.isTyping,
    });
  }

  @SubscribeMessage(SocketEvents.READ)
  async onRead(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { roomId: number },
  ) {
    await this.chat.markRead(client.data.user.sub, body.roomId);
    client.to(`r:${body.roomId}`).emit(SocketEvents.READ, {
      roomId: body.roomId,
      userId: client.data.user.sub,
      at: new Date().toISOString(),
    });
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
