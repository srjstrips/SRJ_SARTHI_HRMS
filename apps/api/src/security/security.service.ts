import { Injectable, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { SecurityEventType } from "@prisma/client";

@Injectable()
export class SecurityService {
  constructor(private prisma: PrismaService) {}

  async getLogs(
    viewerRole: string,
    filters: {
      eventType?: SecurityEventType;
      ip?: string;
      from?: Date;
      to?: Date;
      limit?: number;
    },
  ) {
    if (!["super_admin", "director", "hr"].includes(viewerRole)) {
      throw new ForbiddenException("Not authorized to view security logs");
    }

    return this.prisma.securityLog.findMany({
      where: {
        ...(filters.eventType ? { eventType: filters.eventType } : {}),
        ...(filters.ip ? { ip: filters.ip } : {}),
        ...(filters.from || filters.to
          ? {
              createdAt: {
                ...(filters.from ? { gte: filters.from } : {}),
                ...(filters.to ? { lte: filters.to } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: filters.limit ?? 200,
    });
  }

  async getSummary(viewerRole: string) {
    if (!["super_admin", "director", "hr"].includes(viewerRole)) {
      throw new ForbiddenException();
    }
    const since = new Date(Date.now() - 24 * 3600_000);
    const [failedLogins, rateLimitHits, otpBlocked] = await Promise.all([
      this.prisma.securityLog.count({ where: { eventType: "failed_login", createdAt: { gt: since } } }),
      this.prisma.securityLog.count({ where: { eventType: "rate_limit_hit", createdAt: { gt: since } } }),
      this.prisma.securityLog.count({ where: { eventType: "otp_blocked", createdAt: { gt: since } } }),
    ]);
    return { last24h: { failedLogins, rateLimitHits, otpBlocked } };
  }
}
