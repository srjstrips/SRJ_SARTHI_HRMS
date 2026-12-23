import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { NoticesController } from "./notices.controller";
import { NoticesService } from "./notices.service";

@Module({
  imports: [JwtModule.register({})],
  controllers: [NoticesController],
  providers: [NoticesService],
})
export class NoticesModule {}
