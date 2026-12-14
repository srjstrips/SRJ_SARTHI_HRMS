import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomInt } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { WhatsAppService } from "../notifications/whatsapp.service";

const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const SEND_WINDOW_MINUTES = 10;
const MAX_SENDS_PER_WINDOW = 3;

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
    const since = new Date(Date.now() - SEND_WINDOW_MINUTES * 60_000);
    const recent = await this.prisma.otpToken.count({
      where: { phone, purpose, createdAt: { gt: since } },
    });
    if (recent >= MAX_SENDS_PER_WINDOW) {
      throw new HttpException(
        "Too many OTP requests. Try again later.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const otp = String(randomInt(100000, 1_000_000));
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);

    await this.prisma.otpToken.create({
      data: { phone, purpose, otpHash: hashOtp(otp, phone), expiresAt },
    });

    await this.whatsapp.sendOtp(phone, otp);
    return { sent: true, expiresInSec: OTP_TTL_MINUTES * 60 };
  }

  async verify(phone: string, otp: string, purpose: "signup" | "login"): Promise<void> {
    const row = await this.prisma.otpToken.findFirst({
      where: { phone, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { id: "desc" },
    });
    if (!row) throw new BadRequestException("OTP expired or not found");
    if (row.attempts >= MAX_ATTEMPTS) {
      throw new UnauthorizedException("Too many wrong attempts");
    }

    const expected = hashOtp(otp, phone);
    if (row.otpHash !== expected) {
      await this.prisma.otpToken.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException("Invalid OTP");
    }

    await this.prisma.otpToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
  }
}
