import { Injectable, UnauthorizedException } from "@nestjs/common";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { TokenService } from "./token.service";
import { UserStatus, type Role } from "@sarthi/shared";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private tokens: TokenService,
  ) {}

  async login(username: string, password: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new UnauthorizedException("Invalid credentials");
    if (user.status !== UserStatus.ACTIVE)
      throw new UnauthorizedException(
        user.status === UserStatus.PENDING
          ? "Account pending HR approval"
          : "Account inactive",
      );
    const ok = await argon2.verify(user.passwordHash, password);
    if (!ok) throw new UnauthorizedException("Invalid credentials");

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastLoginIp: ip ?? null },
    });

    const accessToken = await this.tokens.issueAccessToken({
      sub: user.id,
      role: user.role as Role,
      username: user.username,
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
}
