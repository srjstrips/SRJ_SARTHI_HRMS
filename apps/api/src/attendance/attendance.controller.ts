import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { AttendanceService } from "./attendance.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";

@Controller("attendance")
@UseGuards(JwtAuthGuard)
export class AttendanceController {
  constructor(private svc: AttendanceService) {}

  @Post("check-in")
  checkIn(@Req() req: AuthedRequest, @Body() body: { note?: string }) {
    return this.svc.checkIn(req.user.sub, body.note);
  }

  @Post("check-out")
  checkOut(@Req() req: AuthedRequest) {
    return this.svc.checkOut(req.user.sub);
  }

  @Get("today")
  today(@Req() req: AuthedRequest) {
    return this.svc.todayStatus(req.user.sub);
  }

  @Get("my")
  myHistory(@Req() req: AuthedRequest, @Query("month") month?: string) {
    return this.svc.myHistory(req.user.sub, month);
  }

  @Get("team")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr", "director")
  team(@Req() req: AuthedRequest, @Query("date") date?: string) {
    const deptId = undefined; // resolved from user's dept in service
    return this.svc.teamAttendance(deptId, date);
  }

  @Post("mark")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr", "hod")
  mark(
    @Req() req: AuthedRequest,
    @Body() body: { userId: number; date: string; status: string; note?: string },
  ) {
    return this.svc.markManual(req.user.role, body.userId, body.date, body.status, body.note);
  }
}
