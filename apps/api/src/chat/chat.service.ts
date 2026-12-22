import {
  BadRequestException,
  Injectable,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { ChatMessageType } from "@prisma/client";
import { isOnline } from "./presence";

const EDIT_WINDOW_MS = 10 * 60 * 1000;
const lastTouch = new Map<number, number>();

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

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
      members: r.members.map((m) => ({ id: m.user.id, name: m.user.name })),
      isMuted: pref?.isMuted ?? false,
      isStarred: pref?.isStarred ?? false,
      peer: other ? { id: other.id, online: isOnline(other.id, other.lastSeenAt), lastSeenAt: other.lastSeenAt } : null,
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
      };
    });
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
    replyToId?: number;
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
