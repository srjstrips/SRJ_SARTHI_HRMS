import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Req, UseGuards } from "@nestjs/common";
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

  // ── Approvers: Super admin, plus people assigned per department ─────────
  // Access is decided in the service (department scope), not by role.

  /** What the current user may approve: { canApprove, all, departments }. */
  @Get("my-scope")
  @UseGuards(JwtAuthGuard)
  myScope(@Req() req: AuthedRequest) {
    return this.signup.scope(req.user.sub, req.user.role);
  }

  @Get("pending")
  @UseGuards(JwtAuthGuard)
  listPending(@Req() req: AuthedRequest) {
    return this.signup.listPending(req.user.sub, req.user.role);
  }

  @Post(":id/approve")
  @UseGuards(JwtAuthGuard)
  approve(@Param("id", ParseIntPipe) id: number, @Req() req: AuthedRequest) {
    return this.signup.approve(id, req.user.sub, req.user.role);
  }

  @Post(":id/reject")
  @UseGuards(JwtAuthGuard)
  reject(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: AuthedRequest,
    @Body() body: { reason?: string },
  ) {
    return this.signup.reject(id, req.user.sub, req.user.role, body?.reason);
  }

  // ── Super admin: who approves which departments ──────────────────────────

  @Get("approvers")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin")
  listApprovers() {
    return this.signup.listApprovers();
  }

  /** Replace a person's departments. Empty list removes them as an approver. */
  @Put("approvers/:userId")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin")
  setApprover(@Param("userId", ParseIntPipe) userId: number, @Body("departmentIds") departmentIds: number[]) {
    return this.signup.setApprover(userId, Array.isArray(departmentIds) ? departmentIds : []);
  }
}
