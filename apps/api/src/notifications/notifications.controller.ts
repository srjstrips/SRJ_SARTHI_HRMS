import { Body, Controller, Delete, Get, Post, Req, UseGuards } from "@nestjs/common";
import { PushService } from "./push.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";

@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private push: PushService) {}

  // Public VAPID key the web app needs to subscribe to browser push.
  @Get("push/vapid-key")
  vapidKey() {
    return { key: process.env.VAPID_PUBLIC_KEY || null };
  }

  @Post("push/register")
  register(
    @Req() req: AuthedRequest,
    @Body() body: { platform: "web" | "android" | "ios"; token: string },
  ) {
    return this.push.registerToken(req.user.sub, body.platform, body.token);
  }

  @Delete("push/unregister")
  unregister(@Body("token") token: string) {
    return this.push.unregisterToken(token);
  }
}
