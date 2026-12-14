import { Global, Module } from "@nestjs/common";
import { WhatsAppService } from "./whatsapp.service";
import { PushService } from "./push.service";
import { TelegramService } from "./telegram.service";
import { NotificationsController } from "./notifications.controller";
import { PrismaModule } from "../prisma/prisma.module";

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [NotificationsController],
  providers: [WhatsAppService, PushService, TelegramService],
  exports: [WhatsAppService, PushService, TelegramService],
})
export class NotificationsModule {}
