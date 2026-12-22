import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { unlink } from "fs/promises";
import * as path from "path";
import { PrismaService } from "../prisma/prisma.service";

const KEY_ENABLED = "chat.enabled";
const KEY_RETENTION = "chat.retentionDays";
const KEY_LAST_PURGE = "chat.lastPurgeAt";
const uploadRoot = () => path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));

/**
 * Admin side of chat. By design admins see only metadata (who is in a room, how many
 * messages, how much storage) — never the text of private conversations.
 */
@Injectable()
export class ChatAdminService implements OnModuleInit, OnModuleDestroy {
  private log = new Logger("ChatAdmin");
  private cache: { at: number; enabled: boolean; retentionDays: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    // Retention clean-up: check every 6 hours, runs at most once per 20 hours.
    this.timer = setInterval(() => this.purgeIfDue().catch((e) => this.log.warn(`purge failed: ${e.message}`)), 6 * 3600_000);
    setTimeout(() => this.purgeIfDue().catch(() => {}), 60_000);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  // ─── Settings ────────────────────────────────────────────────────────────────

  async getSettings() {
    if (this.cache && Date.now() - this.cache.at < 15_000) return this.cache;
    const rows = await this.prisma.appSetting.findMany({ where: { key: { in: [KEY_ENABLED, KEY_RETENTION] } } });
    const get = (k: string) => rows.find((r) => r.key === k)?.value;
    const retention = Number(get(KEY_RETENTION));
    this.cache = {
      at: Date.now(),
      enabled: get(KEY_ENABLED) !== "false",
      retentionDays: Number.isInteger(retention) && retention > 0 ? retention : 0, // 0 = keep forever
    };
    return this.cache;
  }

  async assertEnabled() {
    if (!(await this.getSettings()).enabled) throw new ForbiddenException("Chat is turned off by the administrator");
  }

  async setSettings(actor: { id: number; name?: string }, body: { enabled?: unknown; retentionDays?: unknown }) {
    const changes: string[] = [];
    if (body.enabled !== undefined) {
      if (typeof body.enabled !== "boolean") throw new BadRequestException("enabled must be true or false");
      await this.put(KEY_ENABLED, String(body.enabled));
      changes.push(`enabled=${body.enabled}`);
    }
    if (body.retentionDays !== undefined) {
      const n = Number(body.retentionDays);
      if (!Number.isInteger(n) || (n !== 0 && (n < 7 || n > 3650))) throw new BadRequestException("Retention must be 0 (keep forever) or between 7 and 3650 days");
      await this.put(KEY_RETENTION, String(n));
      changes.push(`retentionDays=${n}`);
    }
    this.cache = null;
    if (changes.length) await this.audit(actor, "settings_changed", null, changes.join(", "));
    const s = await this.getSettings();
    return { enabled: s.enabled, retentionDays: s.retentionDays };
  }

  private put(key: string, value: string) {
    return this.prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }

  // ─── Monitoring (metadata only) ──────────────────────────────────────────────

  async listRooms() {
    const rooms = await this.prisma.chatRoom.findMany({
      include: { members: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    const stats = await this.prisma.chatMessage.groupBy({
      by: ["roomId"],
      where: { isSystem: false },
      _count: { _all: true },
      _sum: { attachmentSize: true },
      _max: { createdAt: true },
    });
    return rooms.map((r) => {
      const s = stats.find((x) => x.roomId === r.id);
      return {
        id: r.id,
        name: r.name,
        isGroup: r.isGroup,
        createdAt: r.createdAt,
        members: r.members.map((m) => m.user.name),
        messageCount: s?._count._all ?? 0,
        storageBytes: s?._sum.attachmentSize ?? 0,
        lastActivity: s?._max.createdAt ?? null,
      };
    });
  }

  async overview() {
    const [rooms, messages, files] = await Promise.all([
      this.prisma.chatRoom.count(),
      this.prisma.chatMessage.count({ where: { isSystem: false } }),
      this.prisma.chatMessage.aggregate({ where: { attachmentPath: { not: null } }, _count: { _all: true }, _sum: { attachmentSize: true } }),
    ]);
    const last = await this.prisma.appSetting.findUnique({ where: { key: KEY_LAST_PURGE } });
    return { rooms, messages, files: files._count._all, storageBytes: files._sum.attachmentSize ?? 0, lastPurgeAt: last?.value ?? null };
  }

  // ─── Destructive actions (always audited) ────────────────────────────────────

  async wipeRoom(actor: { id: number; name?: string }, roomId: number) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId }, select: { id: true } });
    if (!room) throw new NotFoundException("Room not found");
    const files = await this.prisma.chatMessage.findMany({ where: { roomId, attachmentPath: { not: null } }, select: { attachmentPath: true } });
    const res = await this.prisma.chatMessage.deleteMany({ where: { roomId } });
    await this.removeFiles(files.map((f) => f.attachmentPath!));
    await this.audit(actor, "room_wiped", roomId, `${res.count} messages, ${files.length} files`);
    return { ok: true, deleted: res.count };
  }

  async deleteRoom(actor: { id: number; name?: string }, roomId: number) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId }, select: { id: true, name: true, isGroup: true } });
    if (!room) throw new NotFoundException("Room not found");
    const files = await this.prisma.chatMessage.findMany({ where: { roomId, attachmentPath: { not: null } }, select: { attachmentPath: true } });
    await this.prisma.chatRoom.delete({ where: { id: roomId } });
    await this.removeFiles(files.map((f) => f.attachmentPath!));
    await this.audit(actor, "room_deleted", roomId, `${room.isGroup ? `group "${room.name}"` : "direct chat"}, ${files.length} files`);
    return { ok: true };
  }

  // ─── Retention ───────────────────────────────────────────────────────────────

  private async purgeIfDue() {
    const { retentionDays } = await this.getSettings();
    if (!retentionDays) return;
    const last = await this.prisma.appSetting.findUnique({ where: { key: KEY_LAST_PURGE } });
    if (last && Date.now() - new Date(last.value).getTime() < 20 * 3600_000) return;
    await this.purge();
  }

  /** Delete messages (and their files) older than the retention period. Pinned messages are kept. */
  async purge(retentionDays?: number) {
    const days = retentionDays ?? (await this.getSettings()).retentionDays;
    if (!days) return { deleted: 0, files: 0 };
    const cutoff = new Date(Date.now() - days * 86_400_000);
    const where = { createdAt: { lt: cutoff }, isPinned: false };
    const files = await this.prisma.chatMessage.findMany({ where: { ...where, attachmentPath: { not: null } }, select: { attachmentPath: true } });
    const res = await this.prisma.chatMessage.deleteMany({ where });
    await this.removeFiles(files.map((f) => f.attachmentPath!));
    await this.put(KEY_LAST_PURGE, new Date().toISOString());
    if (res.count) await this.audit(null, "retention_purge", null, `older than ${days} days: ${res.count} messages, ${files.length} files`);
    this.log.log(`retention purge: ${res.count} messages, ${files.length} files`);
    return { deleted: res.count, files: files.length };
  }

  private async removeFiles(keys: string[]) {
    const root = uploadRoot();
    await Promise.all(keys.map(async (k) => {
      const full = path.join(root, k);
      if (full.startsWith(root)) await unlink(full).catch(() => {});
    }));
  }

  // ─── Audit ───────────────────────────────────────────────────────────────────

  async audit(actor: { id: number; name?: string } | null, action: string, roomId: number | null, detail: string | null) {
    await this.prisma.chatAuditLog.create({ data: { actorId: actor?.id ?? null, actorName: actor?.name ?? (actor ? null : "system"), action, roomId, detail } });
  }

  async auditLog(limit = 100) {
    return this.prisma.chatAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: Math.min(Math.max(limit, 1), 500) });
  }

  async actor(userId: number) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
    return { id: userId, name: u?.name };
  }
}
