import { Body, Controller, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { SignupService } from "./signup.service";
import { OtpService } from "../otp/otp.service";
import { SignupSchema, OtpRequestSchema } from "@sarthi/shared";
import { ZodValidationPipe } from "../common/zod.pipe";

@Controller("signup")
export class SignupController {
  constructor(
    private signup: SignupService,
    private otp: OtpService,
  ) {}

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
}
