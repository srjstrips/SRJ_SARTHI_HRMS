import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { KRA_WINDOW_MONTHS, ratingBucket } from "@sarthi/shared";

function monthsBack(n: number, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() - n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthsInWindow(): string[] {
  const list: string[] = [];
  for (let i = 0; i < KRA_WINDOW_MONTHS; i++) list.push(monthsBack(i));
  return list;
}

@Injectable()
export class KraInsightsService {
  constructor(private prisma: PrismaService) {}

  /** Top 5 employees by latest rating within the window. */
  async topPerformers(limit = 5) {
    const window = monthsInWindow();
    const latest = await this.prisma.selfRating.findMany({
      where: { ratingMonth: { in: window }, hodPercentage: { not: null } },
      orderBy: [{ empUserId: "asc" }, { ratingMonth: "desc" }],
    });

    // Reduce to one latest-score row per employee
    const byEmp = new Map<number, { score: number; month: string }>();
    for (const r of latest) {
      if (!byEmp.has(r.empUserId)) {
        byEmp.set(r.empUserId, {
          score: Number(r.hodPercentage),
          month: r.ratingMonth,
        });
      }
    }

    const sorted = [...byEmp.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, limit);

    const users = await this.prisma.user.findMany({
      where: { id: { in: sorted.map(([id]) => id) } },
      select: { id: true, name: true, role: true, department: { select: { name: true } } },
    });
    const uMap = new Map(users.map((u) => [u.id, u]));

    return sorted.map(([id, s]) => ({
      user: uMap.get(id),
      score: s.score,
      month: s.month,
      bucket: ratingBucket(s.score),
    }));
  }

  /** Bottom 3 — latest rating within the window, lowest first. */
  async needsAttention(limit = 3) {
    const window = monthsInWindow();
    const latest = await this.prisma.selfRating.findMany({
      where: { ratingMonth: { in: window }, hodPercentage: { not: null } },
      orderBy: [{ empUserId: "asc" }, { ratingMonth: "desc" }],
    });
    const byEmp = new Map<number, { score: number; month: string }>();
    for (const r of latest) {
      if (!byEmp.has(r.empUserId)) {
        byEmp.set(r.empUserId, {
          score: Number(r.hodPercentage),
          month: r.ratingMonth,
        });
      }
    }
    const sorted = [...byEmp.entries()]
      .sort((a, b) => a[1].score - b[1].score)
      .slice(0, limit);

    const users = await this.prisma.user.findMany({
      where: { id: { in: sorted.map(([id]) => id) } },
      select: { id: true, name: true, role: true, department: { select: { name: true } } },
    });
    const uMap = new Map(users.map((u) => [u.id, u]));
    return sorted.map(([id, s]) => ({
      user: uMap.get(id),
      score: s.score,
      month: s.month,
      bucket: ratingBucket(s.score),
    }));
  }

  /** Director Insights — every HOD's latest two months, with trend. */
  async hodBoard() {
    const window = monthsInWindow();
    const hods = await this.prisma.user.findMany({
      where: { role: "hod", status: "active" },
      select: {
        id: true,
        name: true,
        department: { select: { name: true } },
        profilePicture: true,
        lastLoginIp: true,
      },
    });

    const rows = await this.prisma.hodOverallRating.findMany({
      where: {
        hodUserId: { in: hods.map((h) => h.id) },
        ratingMonth: { in: window },
      },
      orderBy: [{ hodUserId: "asc" }, { ratingMonth: "desc" }],
    });

    return hods.map((h) => {
      const mine = rows.filter((r) => r.hodUserId === h.id);
      const latest = mine[0];
      const prev = mine[1];
      const score = latest ? Number(latest.directorPercentage ?? 0) : 0;
      const prevScore = prev ? Number(prev.directorPercentage ?? 0) : null;
      const trend =
        prevScore === null ? "flat" : score > prevScore ? "up" : score < prevScore ? "down" : "flat";
      return {
        user: h,
        selfPercentage: latest?.selfPercentage ? Number(latest.selfPercentage) : null,
        directorPercentage: latest?.directorPercentage ? Number(latest.directorPercentage) : null,
        month: latest?.ratingMonth ?? null,
        filled: !!latest,
        trend,
        bucket: ratingBucket(score),
      };
    });
  }
}
