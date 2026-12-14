import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  async myRooms(userId: number) {
    const memberships = await this.prisma.chatRoomMember.findMany({
      where: { userId },
      include: {
        room: {
          include: {
            members: { include: { user: { select: { id: true, name: true } } } },
            messages: { orderBy: { id: "desc" }, take: 1 },
          },
        },
      },
      orderBy: { lastReadAt: "desc" },
    });
    return memberships.map((m) => ({
      id: m.room.id,
      name: m.room.name,
      isGroup: m.room.isGroup,
      members: m.room.members.map((rm) => rm.user),
      lastMessage: m.room.messages[0] ?? null,
      lastReadAt: m.lastReadAt,
    }));
  }

  /** Create room (direct with one peer OR group). Reuses direct rooms. */
  async createRoom(creatorId: number, memberIds: number[], name?: string) {
    const distinct = Array.from(new Set([creatorId, ...memberIds]));
    const isGroup = distinct.length > 2;

    if (!isGroup) {
      const [a, b] = distinct;
      // Try to find an existing direct room between these two users
      const existing = await this.prisma.chatRoom.findFirst({
        where: {
          isGroup: false,
          members: { every: { userId: { in: [a, b] } } },
          AND: [
            { members: { some: { userId: a } } },
            { members: { some: { userId: b } } },
          ],
        },
        include: { members: true },
      });
      if (existing && existing.members.length === 2) return existing;
    }

    return this.prisma.chatRoom.create({
      data: {
        name: name ?? null,
        isGroup,
        createdById: creatorId,
        members: { create: distinct.map((userId) => ({ userId })) },
      },
      include: { members: true },
    });
  }

  async ensureMember(userId: number, roomId: number) {
    const m = await this.prisma.chatRoomMember.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (!m) throw new ForbiddenException("Not a room member");
    return m;
  }

  async history(userId: number, roomId: number, before?: number) {
    await this.ensureMember(userId, roomId);
    return this.prisma.chatMessage.findMany({
      where: {
        roomId,
        deleted: false,
        ...(before ? { id: { lt: before } } : {}),
      },
      orderBy: { id: "desc" },
      take: 50,
      include: { sender: { select: { id: true, name: true } } },
    });
  }

  async addMessage(
    userId: number,
    data: { roomId: number; message?: string; attachmentKey?: string; attachmentName?: string },
  ) {
    await this.ensureMember(userId, data.roomId);
    const text = data.message?.trim() || null;
    const attachment = data.attachmentKey
      ? JSON.stringify({ key: data.attachmentKey, name: data.attachmentName })
      : null;
    return this.prisma.chatMessage.create({
      data: {
        roomId: data.roomId,
        senderId: userId,
        message: text,
        attachmentPath: attachment,
      },
      include: { sender: { select: { id: true, name: true } } },
    });
  }

  async markRead(userId: number, roomId: number) {
    await this.ensureMember(userId, roomId);
    await this.prisma.chatRoomMember.update({
      where: { roomId_userId: { roomId, userId } },
      data: { lastReadAt: new Date() },
    });
    return { success: true };
  }

  async addMember(adderId: number, roomId: number, newUserId: number) {
    await this.ensureMember(adderId, roomId);
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException();
    if (!room.isGroup) throw new ForbiddenException("Direct chats cannot add members");
    return this.prisma.chatRoomMember.upsert({
      where: { roomId_userId: { roomId, userId: newUserId } },
      update: {},
      create: { roomId, userId: newUserId },
    });
  }

  async softDeleteMessage(userId: number, messageId: number) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException();
    if (msg.senderId !== userId) throw new ForbiddenException();
    return this.prisma.chatMessage.update({
      where: { id: messageId },
      data: { deleted: true, message: null, attachmentPath: null },
    });
  }
}
