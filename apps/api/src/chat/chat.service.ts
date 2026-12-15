import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { ChatMessageType } from "@prisma/client";

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  // ─── Rooms ───────────────────────────────────────────────────────────────────

  async createDM(userAId: number, userBId: number) {
    // Check if DM already exists
    const existing = await this.prisma.chatRoom.findFirst({
      where: {
        isGroup: false,
        members: { every: { userId: { in: [userAId, userBId] } } },
      },
      include: { members: true },
    });
    if (existing && existing.members.length === 2) return existing;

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
    const allMembers = Array.from(new Set([creatorId, ...memberIds]));
    return this.prisma.chatRoom.create({
      data: {
        name,
        isGroup: true,
        createdById: creatorId,
        members: { create: allMembers.map((uid) => ({ userId: uid })) },
      },
      include: { members: { include: { user: { select: { id: true, name: true } } } } },
    });
  }

  async listRooms(userId: number) {
    return this.prisma.chatRoom.findMany({
      where: { members: { some: { userId } } },
      include: {
        members: { include: { user: { select: { id: true, name: true, profilePicture: true } } } },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
    });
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
    mentionedUserIds?: number[];
  }) {
    await this.assertMember(senderId, roomId);

    const msg = await this.prisma.chatMessage.create({
      data: {
        roomId,
        senderId,
        message: dto.message,
        messageType: dto.messageType ?? "text",
        attachmentPath: dto.attachmentPath,
        attachmentName: dto.attachmentName,
        attachmentSize: dto.attachmentSize,
        mimeType: dto.mimeType,
        parentId: dto.parentId,
        mentions: dto.mentionedUserIds?.length
          ? { create: dto.mentionedUserIds.map((uid) => ({ mentionedId: uid })) }
          : undefined,
      },
      include: {
        sender: { select: { id: true, name: true } },
        reactions: true,
        mentions: true,
        replies: { take: 3, orderBy: { createdAt: "asc" } },
      },
    });

    // Update lastReadAt for sender
    await this.prisma.chatRoomMember.update({
      where: { roomId_userId: { roomId, userId: senderId } },
      data: { lastReadAt: new Date() },
    });

    return msg;
  }

  async getMessages(userId: number, roomId: number, cursor?: number, limit = 50) {
    await this.assertMember(userId, roomId);
    return this.prisma.chatMessage.findMany({
      where: {
        roomId,
        deleted: false,
        parentId: null, // top-level only; replies fetched via getThread
        ...(cursor ? { id: { lt: cursor } } : {}),
      },
      include: {
        sender: { select: { id: true, name: true } },
        reactions: { include: { user: { select: { id: true, name: true } } } },
        mentions: true,
        _count: { select: { replies: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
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

  async deleteMessage(userId: number, messageId: number, userRole: string) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException();
    if (msg.senderId !== userId && !["super_admin", "hr"].includes(userRole)) {
      throw new ForbiddenException();
    }
    return this.prisma.chatMessage.update({ where: { id: messageId }, data: { deleted: true } });
  }

  // ─── Reactions ───────────────────────────────────────────────────────────────

  async toggleReaction(userId: number, messageId: number, emoji: string) {
    const existing = await this.prisma.chatReaction.findUnique({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
    });
    if (existing) {
      await this.prisma.chatReaction.delete({
        where: { messageId_userId_emoji: { messageId, userId, emoji } },
      });
      return { reacted: false, emoji };
    }
    await this.prisma.chatReaction.create({ data: { messageId, userId, emoji } });
    return { reacted: true, emoji };
  }

  // ─── Pin ─────────────────────────────────────────────────────────────────────

  async pinMessage(userId: number, messageId: number, pinned: boolean) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) throw new NotFoundException();
    await this.assertMember(userId, msg.roomId);
    return this.prisma.chatMessage.update({ where: { id: messageId }, data: { isPinned: pinned } });
  }

  async getPinnedMessages(userId: number, roomId: number) {
    await this.assertMember(userId, roomId);
    return this.prisma.chatMessage.findMany({
      where: { roomId, isPinned: true, deleted: false },
      include: { sender: { select: { id: true, name: true } } },
    });
  }

  // ─── Star / Mute (per user preferences) ─────────────────────────────────────

  async setRoomPreference(userId: number, roomId: number, prefs: { isStarred?: boolean; isMuted?: boolean }) {
    return this.prisma.userChatPreference.upsert({
      where: { userId_roomId: { userId, roomId } },
      create: { userId, roomId, ...prefs },
      update: prefs,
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

  // ─── Admin monitoring ────────────────────────────────────────────────────────

  async adminListRooms(viewerRole: string) {
    if (!["super_admin", "hr", "director"].includes(viewerRole)) throw new ForbiddenException();
    return this.prisma.chatRoom.findMany({
      include: {
        _count: { select: { members: true, messages: true } },
      },
      orderBy: { createdAt: "desc" },
    });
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
