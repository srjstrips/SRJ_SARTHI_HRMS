import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

type AdminApp = import("firebase-admin/app").App;

@Injectable()
export class PushService implements OnModuleInit {
  private readonly log = new Logger("PushService");
  private adminApp: AdminApp | null = null;
  private messaging: any = null;

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.initFirebase();
  }

  private async initFirebase() {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    let privateKey = process.env.FIREBASE_PRIVATE_KEY;

    if (!projectId || !clientEmail || !privateKey) {
      this.log.warn(
        "[DEV] FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY not set — push notifications disabled",
      );
      return;
    }

    // .env files store the private key with literal "\n" escapes; convert to real newlines.
    privateKey = privateKey.replace(/\\n/g, "\n");

    try {
      const admin = await import("firebase-admin");
      if (admin.apps.length === 0) {
        this.adminApp = admin.initializeApp({
          credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
        });
      } else {
        this.adminApp = admin.app();
      }
      this.messaging = admin.messaging();
      this.log.log(`Firebase Admin initialized (project: ${projectId})`);
    } catch (e: any) {
      this.log.error(`Firebase init failed: ${e?.message}`);
    }
  }

  async sendToUsers(userIds: number[], payload: PushPayload) {
    if (!userIds.length) return;
    const tokens = await this.prisma.pushToken.findMany({
      where: { userId: { in: userIds } },
    });
    if (!tokens.length) return;
    await this.sendFcm(
      tokens.map((t) => t.token),
      payload,
    );
  }

  private async sendFcm(tokens: string[], payload: PushPayload) {
    if (!tokens.length) return;
    if (!this.messaging) {
      this.log.warn(`[DEV] FCM not initialized, skipping push to ${tokens.length} tokens`);
      return;
    }

    // Stringify data — FCM requires string-only values
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(payload.data ?? {})) {
      data[k] = typeof v === "string" ? v : JSON.stringify(v);
    }

    // sendEachForMulticast handles up to 500 tokens per call
    const CHUNK = 500;
    for (let i = 0; i < tokens.length; i += CHUNK) {
      const batch = tokens.slice(i, i + CHUNK);
      try {
        const res = await this.messaging.sendEachForMulticast({
          tokens: batch,
          notification: { title: payload.title, body: payload.body },
          data,
          android: { priority: "high", notification: { sound: "default" } },
          apns: { payload: { aps: { sound: "default" } } },
          webpush: { notification: { icon: "/srj-logo.png" } },
        });

        // Clean up tokens FCM reports as invalid
        const stale: string[] = [];
        res.responses.forEach((r: any, idx: number) => {
          if (!r.success) {
            const code = r.error?.code;
            if (
              code === "messaging/registration-token-not-registered" ||
              code === "messaging/invalid-registration-token" ||
              code === "messaging/invalid-argument"
            ) {
              stale.push(batch[idx]);
            } else {
              this.log.warn(`FCM send error (${code}): ${r.error?.message}`);
            }
          }
        });
        if (stale.length) {
          await this.prisma.pushToken.deleteMany({ where: { token: { in: stale } } });
          this.log.log(`Pruned ${stale.length} stale FCM tokens`);
        }

        this.log.log(`FCM: sent ${res.successCount}/${batch.length}`);
      } catch (e: any) {
        this.log.error(`FCM batch failed: ${e?.message}`);
      }
    }
  }

  async registerToken(userId: number, platform: "web" | "android" | "ios", token: string) {
    return this.prisma.pushToken.upsert({
      where: { token },
      create: { userId, platform, token },
      update: { userId, platform },
    });
  }

  async unregisterToken(token: string) {
    await this.prisma.pushToken.deleteMany({ where: { token } });
    return { success: true };
  }
}
