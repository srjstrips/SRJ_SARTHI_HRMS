import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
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
const MeResetSchema = z.object({ otp: z.string().length(6), newPassword: z.string().min(6) });
const MeUsernameSchema = z.object({
  otp: z.string().length(6),
  newUsername: z.string().trim().min(3).max(60).regex(/^[a-zA-Z0-9_.]+$/, "Use only letters, numbers, _ and ."),
});
const MeNumberSendSchema = z.object({ newPhone: z.string().regex(/^\d{10}$/) });
const MeNumberVerifySchema = z.object({ newPhone: z.string().regex(/^\d{10}$/), otp: z.string().length(6) });

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post("login")
  @SkipThrottle()
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) body: { username: string; password: string },
    @Req() req: Request,
  ) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.ip;
    return this.auth.initiateLogin(body.username, body.password, ip);
  }

  @Post("login/verify-otp")
  @SkipThrottle()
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
  @SkipThrottle()
  phoneSend(@Body(new ZodValidationPipe(PhoneSendSchema)) body: { phone: string }) {
    return this.auth.phoneLoginSend(body.phone);
  }

  @Post("otp/verify")
  @SkipThrottle()
  async phoneVerify(
    @Body(new ZodValidationPipe(PhoneVerifySchema)) body: { phone: string; otp: string },
    @Req() req: Request,
  ) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.ip;
    return this.auth.phoneLoginVerify(body.phone, body.otp, ip);
  }

  @Post("forgot-password/send")
  @SkipThrottle()
  forgotSend(@Body(new ZodValidationPipe(ForgotSendSchema)) body: { phone: string }) {
    return this.auth.forgotPasswordSend(body.phone);
  }

  @Post("forgot-password/reset")
  @SkipThrottle()
  forgotReset(@Body(new ZodValidationPipe(ForgotResetSchema)) body: { phone: string; otp: string; newPassword: string }) {
    return this.auth.forgotPasswordReset(body.phone, body.otp, body.newPassword);
  }

  /** Forgot username: step 1, WhatsApp OTP to the registered number. */
  @Post("forgot-username/send")
  @SkipThrottle()
  forgotUserSend(@Body(new ZodValidationPipe(ForgotSendSchema)) body: { phone: string }) {
    return this.auth.forgotUsernameSend(body.phone);
  }

  /** Forgot username: step 2, verify OTP and show the username(s) on that number. */
  @Post("forgot-username/verify")
  @SkipThrottle()
  forgotUserVerify(@Body(new ZodValidationPipe(ForgotUserVerifySchema)) body: { phone: string; otp: string }) {
    return this.auth.forgotUsernameVerify(body.phone, body.otp);
  }

  // Logged-in account: WhatsApp OTP to the user's own registered number
  @Post("me/otp/send")
  @UseGuards(JwtAuthGuard)
  @SkipThrottle()
  meOtpSend(@Req() req: AuthedRequest) {
    return this.auth.meOtpSend(req.user.sub);
  }

  @Post("me/reset-password")
  @UseGuards(JwtAuthGuard)
  @SkipThrottle()
  meResetPassword(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(MeResetSchema)) body: { otp: string; newPassword: string },
  ) {
    return this.auth.meResetPassword(req.user.sub, body.otp, body.newPassword);
  }

  @Post("me/change-username")
  @UseGuards(JwtAuthGuard)
  @SkipThrottle()
  meChangeUsername(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(MeUsernameSchema)) body: { otp: string; newUsername: string },
  ) {
    return this.auth.meChangeUsername(req.user.sub, body.otp, body.newUsername);
  }

  // Logged-in account: change WhatsApp number -- OTP goes to the NEW number.
  @Post("me/change-number/send")
  @UseGuards(JwtAuthGuard)
  @SkipThrottle()
  meChangeNumberSend(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(MeNumberSendSchema)) body: { newPhone: string },
  ) {
    return this.auth.meChangeNumberSend(req.user.sub, body.newPhone);
  }

  @Post("me/change-number/verify")
  @UseGuards(JwtAuthGuard)
  @SkipThrottle()
  meChangeNumberVerify(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(MeNumberVerifySchema)) body: { newPhone: string; otp: string },
  ) {
    return this.auth.meChangeNumberVerify(req.user.sub, body.otp, body.newPhone);
  }
}
