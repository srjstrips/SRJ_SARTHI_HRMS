import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { TokenService } from "./token.service";
import { OtpService } from "../otp/otp.service";
import { UserStatus, type Role } from "@sarthi/shared";


@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private tokens: TokenService,
    private otp: OtpService,
  ) {}

  // Step 1: validate credentials, send OTP
  async initiateLogin(username: string, password: string, ip?: string) {
    // No login lockout (owner decision); failed attempts are still logged.
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { profile: { select: { contactNumber: true } } },
    });

    if (!user) {
      await this.logSecurity("failed_login", { username, ip, detail: "User not found" });
      throw new UnauthorizedException("Invalid credentials");
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(
        user.status === UserStatus.PENDING
          ? "Account pending HR approval"
          : "Account inactive",
      );
    }

    const ok = await this.verifyPassword(user, password);
    if (!ok) {
      await this.logSecurity("failed_login", { username, ip, detail: "Wrong password" });
      throw new UnauthorizedException("Invalid credentials");
    }

    // Issue tokens directly -- OTP step disabled
    return this.issueSession(user, ip);
  }

  // Step 2: verify OTP and issue tokens
  async verifyLoginOtp(username: string, otp: string, ip?: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { profile: true },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException("Invalid session");
    }

    const phone = user.profile?.contactNumber;
    if (!phone) throw new UnauthorizedException("No phone registered");

    try {
      await this.otp.verify(phone, otp, "login");
    } catch {
      await this.logSecurity("failed_login", { username, ip, detail: "Wrong OTP" });
      throw new UnauthorizedException("Invalid or expired OTP");
    }

    return this.issueSession(user, ip);
  }

  private async issueSession(user: { id: number; name: string; username: string; role: string }, ip?: string) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastLoginIp: ip ?? null },
    });

    const companyMap = await this.prisma.companyUserMap.findFirst({
      where: { userId: user.id },
      select: { companyId: true },
    });

    const accessToken = await this.tokens.issueAccessToken({
      sub: user.id,
      role: user.role as Role,
      username: user.username,
      companyId: companyMap?.companyId ?? undefined,
    });
    const refreshToken = await this.tokens.issueRefreshToken(user.id);
    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
    };
  }

  async refresh(oldToken: string) {
    const rotated = await this.tokens.rotateRefreshToken(oldToken);
    if (!rotated) throw new UnauthorizedException("Invalid refresh token");
    const user = await this.prisma.user.findUnique({ where: { id: rotated.userId } });
    if (!user || user.status !== UserStatus.ACTIVE)
      throw new UnauthorizedException("Account unavailable");
    const accessToken = await this.tokens.issueAccessToken({
      sub: user.id,
      role: user.role as Role,
      username: user.username,
    });
    return { accessToken, refreshToken: rotated.newToken };
  }

  async logout(userId: number) {
    await this.tokens.revokeAllForUser(userId);
  }

  private async findProfileByPhone(phone: string) {
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return null;
    const rows = await this.prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM "EmployeeProfile"
      WHERE right(regexp_replace("contactNumber", '[^0-9]', '', 'g'), 10) = ${digits}
      ORDER BY id
      LIMIT 1`;
    if (rows.length === 0) return null;
    return this.prisma.employeeProfile.findUnique({
      where: { id: rows[0].id },
      include: { user: true },
    });
  }

  // WhatsApp OTP login: step 1 -- send OTP to phone
  async phoneLoginSend(phone: string) {
    const profile = await this.findProfileByPhone(phone);
    this.assertPhoneUsable(profile);
    return this.otp.send(phone, "login");
  }

  // Clear, actionable errors for phone login (internal HR app: users need to
  // know *why* no OTP arrived, e.g. number not registered).
  private assertPhoneUsable(
    profile: { user: { status: string } } | null,
  ): asserts profile is { user: { status: string } } {
    if (!profile) {
      throw new NotFoundException("This number is not registered. Please contact HR to add your mobile number.");
    }
    if (profile.user.status === UserStatus.PENDING) {
      throw new ForbiddenException("Your account is awaiting approval. Please contact HR.");
    }
    if (profile.user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException("Your account is inactive. Please contact HR.");
    }
  }

  // WhatsApp OTP login: step 2 -- verify OTP and issue tokens
  async phoneLoginVerify(phone: string, otp: string, ip?: string) {
    const profile = await this.findProfileByPhone(phone);
    this.assertPhoneUsable(profile);
    try {
      await this.otp.verify(phone, otp, "login");
    } catch (e) {
      await this.logSecurity("failed_login", { ip, detail: "Wrong WhatsApp OTP" });
      throw e;
    }
    return this.issueSession(profile.user, ip);
  }

  // Forgot password: step 1 -- send OTP to phone
  async forgotPasswordSend(phone: string) {
    const profile = await this.findProfileByPhone(phone);
    this.assertPhoneUsable(profile);
    await this.otp.send(phone, "login");
    return { sent: true };
  }

  // Forgot username: step 1 -- same checks as password reset, then a WhatsApp OTP
  async forgotUsernameSend(phone: string) {
    const profile = await this.findProfileByPhone(phone);
    this.assertPhoneUsable(profile);
    await this.otp.send(phone, "login");
    return { sent: true };
  }

  // Forgot username: step 2 -- after the OTP, list every active account on that number
  async forgotUsernameVerify(phone: string, otp: string) {
    const profile = await this.findProfileByPhone(phone);
    this.assertPhoneUsable(profile);
    await this.otp.verify(phone, otp, "login");
    const digits = phone.replace(/\D/g, "").slice(-10);
    const rows = await this.prisma.$queryRaw<{ username: string; name: string }[]>`
      SELECT u.username, u.name FROM "EmployeeProfile" p JOIN "User" u ON u.id = p."userId"
      WHERE right(regexp_replace(p."contactNumber", '[^0-9]', '', 'g'), 10) = ${digits}
        AND u.status = 'active'
      ORDER BY u.id`;
    return { usernames: rows };
  }

  // Forgot password: step 2 â€" verify OTP + set new password
  async forgotPasswordReset(phone: string, otp: string, newPassword: string) {
    const profile = await this.findProfileByPhone(phone);
    this.assertPhoneUsable(profile);
    await this.otp.verify(phone, otp, "login");
    const hash = await argon2.hash(newPassword);
    await this.prisma.user.update({
      where: { id: profile.userId },
      data: { passwordHash: hash, legacyPasswordHash: null },
    });
    return { success: true };
  }

  // Logged-in account: the user's own registered WhatsApp number (last 10 digits)
  private async myPhone(userId: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new UnauthorizedException("Invalid session");
    const phone = (user.profile?.contactNumber ?? "").replace(/\D/g, "").slice(-10);
    if (phone.length !== 10) {
      throw new BadRequestException("No WhatsApp number on your profile. Please contact HR to add it.");
    }
    return { user, phone };
  }

  async meOtpSend(userId: number) {
    const { phone } = await this.myPhone(userId);
    await this.otp.send(phone, "login");
    return { sent: true, phone: `******${phone.slice(-4)}` };
  }

  async meResetPassword(userId: number, otp: string, newPassword: string) {
    const { phone } = await this.myPhone(userId);
    await this.otp.verify(phone, otp, "login");
    const hash = await argon2.hash(newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hash, legacyPasswordHash: null },
    });
    return { success: true };
  }

  async meChangeUsername(userId: number, otp: string, newUsername: string) {
    const { user, phone } = await this.myPhone(userId);
    const wanted = newUsername.trim();
    if (wanted === user.username) throw new BadRequestException("This is already your username.");
    const taken = await this.prisma.user.findFirst({
      where: { username: { equals: wanted, mode: "insensitive" }, NOT: { id: userId } },
      select: { id: true },
    });
    if (taken) throw new ConflictException("This username is already taken. Try another one.");
    await this.otp.verify(phone, otp, "login");
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { username: wanted } });
    } catch (e: any) {
      if (e?.code === "P2002") throw new ConflictException("This username is already taken. Try another one.");
      throw e;
    }
    return { username: wanted };
  }

  // Logged-in account: change WhatsApp number -- step 1, OTP goes to the NEW
  // number (proves the user actually controls it, not the old one).
  async meChangeNumberSend(userId: number, newPhone: string) {
    await this.myPhone(userId); // only confirms the session/account is valid
    const digits = newPhone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) throw new BadRequestException("Enter a valid 10-digit mobile number.");

    const existing = await this.findProfileByPhone(digits);
    if (existing && existing.userId !== userId && existing.user.status === UserStatus.ACTIVE) {
      throw new ConflictException("This number is already registered to another account.");
    }

    await this.otp.send(digits, "login");
    return { sent: true, phone: `******${digits.slice(-4)}` };
  }

  // Step 2: verify OTP on the new number, then save it to the profile.
  // myPhone() (called by the send step before this can run) already guarantees
  // the profile exists, so a plain update is safe here.
  async meChangeNumberVerify(userId: number, otp: string, newPhone: string) {
    const digits = newPhone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) throw new BadRequestException("Enter a valid 10-digit mobile number.");

    const existing = await this.findProfileByPhone(digits);
    if (existing && existing.userId !== userId && existing.user.status === UserStatus.ACTIVE) {
      throw new ConflictException("This number is already registered to another account.");
    }

    await this.otp.verify(digits, otp, "login");

    await this.prisma.employeeProfile.update({
      where: { userId },
      data: { contactNumber: digits },
    });

    return { phone: `******${digits.slice(-4)}` };
  }

  private async verifyPassword(
    user: { id: number; passwordHash: string; legacyPasswordHash: string | null },
    password: string,
  ): Promise<boolean> {
    if (user.passwordHash) {
      try {
        if (await argon2.verify(user.passwordHash, password)) return true;
      } catch {
        // not an argon2 hash â€" fall through to legacy
      }
    }
    if (user.legacyPasswordHash) {
      // PHP uses $2y$; bcryptjs understands $2a$/$2b$ natively â€" normalize prefix.
      const normalized = user.legacyPasswordHash.replace(/^\$2y\$/, "$2a$");
      if (await bcrypt.compare(password, normalized)) {
        const newHash = await argon2.hash(password);
        await this.prisma.user.update({
          where: { id: user.id },
          data: { passwordHash: newHash, legacyPasswordHash: null },
        });
        return true;
      }
    }
    return false;
  }

  private async logSecurity(
    eventType: "failed_login" | "rate_limit_hit" | "suspicious_activity" | "otp_blocked",
    opts: { username?: string; ip?: string; detail?: string },
  ) {
    await this.prisma.securityLog.create({
      data: { eventType, username: opts.username, ip: opts.ip, detail: opts.detail },
    });
  }
}


