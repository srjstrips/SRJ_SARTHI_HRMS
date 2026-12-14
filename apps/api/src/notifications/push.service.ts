import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
}

@Injectable()
export class PushService {
  private readonly log = new Logger("PushService");

  constructor(private prisma: PrismaService) {}

  // Send push to one or multiple users
  async sendToUsers(userIds: number[], payload: PushPayload) {
    const tokens = await this.prisma.pushToken.findMany({
      where: { userId: { in: userIds } },
    });

    const webTokens = tokens.filter((t) => t.platform === "web");
    const expoTokens = tokens.filter((t) => t.platform === "android" || t.platform === "ios");

    await Promise.allSettled([
      this.sendVapid(webTokens.map((t) => t.token), payload),
      this.sendExpo(expoTokens.map((t) => t.token), payload),
    ]);
  }

  // ─── VAPID Web Push ───────────────────────────────────────────────────────────

  private async sendVapid(subscriptions: string[], payload: PushPayload) {
    if (!subscriptions.length) return;
    const vapidPublic = process.env.VAPID_PUBLIC_KEY;
    const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
    const vapidSubject = process.env.VAPID_SUBJECT ?? "mailto:admin@srjsteel.in";

    if (!vapidPublic || !vapidPrivate) {
      this.log.warn("[DEV] VAPID not configured, skipping web push");
      return;
    }

    // Dynamic import to avoid making webpush a hard dep
    const webpush = await import("web-push").catch(() => null);
    if (!webpush) {
      this.log.warn("web-push not installed");
      return;
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    for (const sub of subscriptions) {
      try {
        const parsed = JSON.parse(sub);
        await (webpush as any).sendNotification(parsed, JSON.stringify(payload));
      } catch (e: any) {
        this.log.warn(`VAPID send failed: ${e?.message}`);
      }
    }
  }

  // ─── Expo Push Notifications ──────────────────────────────────────────────────

  private async sendExpo(tokens: string[], payload: PushPayload) {
    if (!tokens.length) return;
    const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

    const messages = tokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
      sound: "default",
    }));

    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages),
      });
      if (!res.ok) {
        this.log.error(`Expo push failed: ${res.status}`);
      }
    } catch (e: any) {
      this.log.error(`Expo push error: ${e?.message}`);
    }
  }

  // ─── Register / Unregister tokens ────────────────────────────────────────────

  async registerToken(userId: number, platform: "web" | "android" | "ios", token: string) {
    return this.prisma.pushToken.upsert({
      where: { token },
      create: { userId, platform, token },
      update: { userId },
    });
  }

  async unregisterToken(token: string) {
    await this.prisma.pushToken.deleteMany({ where: { token } });
    return { success: true };
  }
}
