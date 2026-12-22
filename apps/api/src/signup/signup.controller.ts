import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { SignupService } from "./signup.service";
import { OtpService } from "../otp/otp.service";
import { SignupSchema, OtpRequestSchema } from "@sarthi/shared";
import { ZodValidationPipe } from "../common/zod.pipe";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";

import { Roles, RolesGuard } from "../auth/roles.guard";

@Controller("signup")
export class SignupController {
  constructor(
    private signup: SignupService,
    private otp: OtpService,
  ) {}

  // ── Public: submit signup ────────────────────────────────────────────────
  @Post("otp/send")
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  async sendOtp(
    @Body(new ZodValidationPipe(OtpRequestSchema)) body: z.infer<typeof OtpRequestSchema>,
  ) {
    return this.otp.send(body.phone, "signup");
  }

  @Post()
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  async submit(@Body(new ZodValidationPipe(SignupSchema)) body: z.infer<typeof SignupSchema>) {
    return this.signup.submit(body);
  }

  // ── HR/Admin: manage pending signups ─────────────────────────────────────
  @Get("pending")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "director", "hr", "hod")
  listPending(@Req() req: AuthedRequest) {
    return this.signup.listPending(req.user.role, req.user.sub, (req.user as any).companyId);
  }

  @Post(":id/approve")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "director", "hr", "hod")
  approve(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: AuthedRequest,
  ) {
    return this.signup.approve(id, req.user.sub);
  }

  @Post(":id/reject")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "director", "hr", "hod")
  reject(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: AuthedRequest,
    @Body() body: { reason?: string },
  ) {
    return this.signup.reject(id, req.user.sub, body.reason);
  }
}
