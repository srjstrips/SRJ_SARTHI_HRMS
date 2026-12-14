import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthService } from "./auth.service";
import { LoginSchema, RefreshSchema } from "@sarthi/shared";
import { ZodValidationPipe } from "../common/zod.pipe";
import { JwtAuthGuard, type AuthedRequest } from "./jwt.guard";

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post("login")
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) body: { username: string; password: string },
    @Req() req: Request,
  ) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.ip;
    return this.auth.login(body.username, body.password, ip);
  }

  @Post("refresh")
  async refresh(
    @Body(new ZodValidationPipe(RefreshSchema)) body: { refreshToken: string },
  ) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post("logout")
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: AuthedRequest) {
    await this.auth.logout(req.user.sub);
    return { success: true };
  }
}
