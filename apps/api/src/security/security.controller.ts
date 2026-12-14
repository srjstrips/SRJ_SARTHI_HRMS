import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { SecurityService } from "./security.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";

@Controller("security")
@UseGuards(JwtAuthGuard)
export class SecurityController {
  constructor(private security: SecurityService) {}

  @Get("logs")
  logs(@Req() req: AuthedRequest, @Query() q: any) {
    return this.security.getLogs(req.user.role, {
      eventType: q.eventType,
      ip: q.ip,
      from: q.from ? new Date(q.from) : undefined,
      to: q.to ? new Date(q.to) : undefined,
      limit: q.limit ? Number(q.limit) : undefined,
    });
  }

  @Get("summary")
  summary(@Req() req: AuthedRequest) {
    return this.security.getSummary(req.user.role);
  }
}
