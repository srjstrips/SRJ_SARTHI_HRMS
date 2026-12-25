import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomInt } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { WhatsAppService } from "../notifications/whatsapp.service";

const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;

function hashOtp(otp: string, phone: string): string {
  return createHash("sha256").update(`${phone}:${otp}`).digest("hex");
}

@Injectable()
export class OtpService {
  constructor(
    private prisma: PrismaService,
    private whatsapp: WhatsAppService,
  ) {}

  async send(phone: string, purpose: "signup" | "login") {
    // No send limit (owner decision): users may request a new OTP any time.
    const otp = String(randomInt(100000, 1_000_000));
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);

    const row = await this.prisma.otpToken.create({
      data: { phone, purpose, otpHash: hashOtp(otp, phone), expiresAt },
    });

    try {
      await this.whatsapp.sendOtp(phone, otp);
    } catch (e) {
      await this.prisma.otpToken.delete({ where: { id: row.id } }).catch(() => undefined);
      throw e;
    }
    return { sent: true, expiresInSec: OTP_TTL_MINUTES * 60 };
  }

  async verify(phone: string, otp: string, purpose: "signup" | "login"): Promise<void> {
    const row = await this.prisma.otpToken.findFirst({
      where: { phone, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { id: "desc" },
    });
    if (!row) throw new BadRequestException("OTP expired or not requested. Please request a new OTP.");
    if (row.attempts >= MAX_ATTEMPTS) {
      throw new UnauthorizedException("Too many wrong attempts. Please request a new OTP.");
    }

    const expected = hashOtp(otp, phone);
    if (row.otpHash !== expected) {
      await this.prisma.otpToken.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      const left = MAX_ATTEMPTS - (row.attempts + 1);
      throw new UnauthorizedException(
        left > 0
          ? `Wrong OTP. ${left} attempt${left === 1 ? "" : "s"} left.`
          : "Wrong OTP. No attempts left — please request a new OTP.",
      );
    }

    await this.prisma.otpToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
  }
}
