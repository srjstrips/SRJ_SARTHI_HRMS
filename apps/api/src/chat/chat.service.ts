import {
  BadRequestException,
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
        members: { create: allMembers.map((uid) => ({ userId: uid })) },
      },
      include: { members: { include: { user: { select: { id: true, name: true } } } } },
    });
  }

  async listRooms(userId: number) {
    const rooms = await this.prisma.chatRoom.findMany({
      where: { members: { some: { userId } } },
      include: {
        members: { include: { user: { select: { id: true, name: true, profilePicture: true } } } },
        messages: {
          where: { deleted: false, parentId: null },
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
    // Flatten to the shape both clients expect; newest activity first.
    const out = rooms.map((r, i) => ({
      id: r.id,
      name: r.name,
      isGroup: r.isGroup,
      members: r.members.map((m) => ({ id: m.user.id, name: m.user.name })),
      unreadCount: unread[i],
      lastMessage: r.messages[0]
        ? {
            id: r.messages[0].id,
            message: r.messages[0].message,
            createdAt: r.messages[0].createdAt,
            senderId: r.messages[0].sender.id,
            senderName: r.messages[0].sender.name,
          }
        : null,
      _t: (r.messages[0]?.createdAt ?? r.createdAt).getTime(),
    }));
    out.sort((a, b) => b._t - a._t);
    return out.map(({ _t, ...rest }) => rest);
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

    const text = typeof dto.message === "string" ? dto.message.trim() : "";
    if (!text && !dto.attachmentPath) throw new BadRequestException("Message cannot be empty");
    if (text.length > 4000) throw new BadRequestException("Message is too long (max 4000 characters)");
    if (dto.parentId) {
      const parent = await this.prisma.chatMessage.findUnique({ where: { id: dto.parentId }, select: { roomId: true } });
      if (!parent || parent.roomId !== roomId) throw new BadRequestException("Reply target not found in this chat");
    }

    const msg = await this.prisma.chatMessage.create({
      data: {
        roomId,
        senderId,
        message: text || undefined,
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
