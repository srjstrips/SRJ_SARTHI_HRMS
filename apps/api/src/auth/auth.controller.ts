import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthService } from "./auth.service";
import { LoginSchema, RefreshSchema } from "@sarthi/shared";
import { ZodValidationPipe } from "../common/zod.pipe";
import { JwtAuthGuard, type AuthedRequest } from "./jwt.guard";
import { z } from "zod";

const OtpVerifySchema = z.object({ username: z.string(), otp: z.string().length(6) });
const PhoneSendSchema = z.object({ phone: z.string().regex(/^\d{10}$/) });
const PhoneVerifySchema = z.object({ phone: z.string().regex(/^\d{10}$/), otp: z.string().length(6) });
const ForgotSendSchema = z.object({ phone: z.string().regex(/^\d{10}$/) });
const ForgotUserVerifySchema = z.object({ phone: z.string().regex(/^\d{10}$/), otp: z.string().length(6) });
const ForgotResetSchema = z.object({ phone: z.string().regex(/^\d{10}$/), otp: z.string().length(6), newPassword: z.string().min(6) });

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
    return this.auth.initiateLogin(body.username, body.password, ip);
  }

  @Post("login/verify-otp")
  @Throttle({ default: { limit: 10, ttl: 300_000 } })
  async verifyOtp(
    @Body(new ZodValidationPipe(OtpVerifySchema)) body: { username: string; otp: string },
    @Req() req: Request,
  ) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.ip;
    return this.auth.verifyLoginOtp(body.username, body.otp, ip);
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

  @Post("otp/send")
  @Throttle({ default: { limit: 3, ttl: 300_000 } })
  phoneSend(@Body(new ZodValidationPipe(PhoneSendSchema)) body: { phone: string }) {
    return this.auth.phoneLoginSend(body.phone);
  }

  @Post("otp/verify")
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  async phoneVerify(
    @Body(new ZodValidationPipe(PhoneVerifySchema)) body: { phone: string; otp: string },
    @Req() req: Request,
  ) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.ip;
    return this.auth.phoneLoginVerify(body.phone, body.otp, ip);
  }

  @Post("forgot-password/send")
  @Throttle({ default: { limit: 3, ttl: 300_000 } })
  forgotSend(@Body(new ZodValidationPipe(ForgotSendSchema)) body: { phone: string }) {
    return this.auth.forgotPasswordSend(body.phone);
  }

  @Post("forgot-password/reset")
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  forgotReset(@Body(new ZodValidationPipe(ForgotResetSchema)) body: { phone: string; otp: string; newPassword: string }) {
    return this.auth.forgotPasswordReset(body.phone, body.otp, body.newPassword);
  }

  /** Forgot username: step 1, WhatsApp OTP to the registered number. */
  @Post("forgot-username/send")
  @Throttle({ default: { limit: 3, ttl: 300_000 } })
  forgotUserSend(@Body(new ZodValidationPipe(ForgotSendSchema)) body: { phone: string }) {
    return this.auth.forgotUsernameSend(body.phone);
  }

  /** Forgot username: step 2, verify OTP and show the username(s) on that number. */
  @Post("forgot-username/verify")
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  forgotUserVerify(@Body(new ZodValidationPipe(ForgotUserVerifySchema)) body: { phone: string; otp: string }) {
    return this.auth.forgotUsernameVerify(body.phone, body.otp);
  }
}
