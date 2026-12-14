import { Module } from "@nestjs/common";
import { SignupController } from "./signup.controller";
import { SignupService } from "./signup.service";
import { OtpModule } from "../otp/otp.module";

@Module({
  imports: [OtpModule],
  controllers: [SignupController],
  providers: [SignupService],
})
export class SignupModule {}
