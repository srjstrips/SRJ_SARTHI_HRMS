import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { DashboardService } from "./dashboard.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";

@Controller("dashboard")
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private dashboard: DashboardService) {}

  @Get()
  get(@Req() req: AuthedRequest) {
    return this.dashboard.get(req.user.sub, req.user.role, (req.user as any).deptId);
  }
}
