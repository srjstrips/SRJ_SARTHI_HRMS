import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { LeaveService } from "./leave.service";
import { LeaveApplySchema, LeaveDecisionSchema } from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";
import { Roles, RolesGuard } from "../auth/roles.guard";

@Controller("leave")
@UseGuards(JwtAuthGuard)
export class LeaveController {
  constructor(private leave: LeaveService) {}

  @Get("me")
  me(@Req() req: AuthedRequest, @Query("year") year?: string) {
    return this.leave.list(req.user.sub, { year: year ? Number(year) : undefined });
  }

  @Get("balance")
  balance(@Req() req: AuthedRequest, @Query("year") year?: string) {
    const y = year ? Number(year) : new Date().getFullYear();
    return this.leave.getBalance(req.user.sub, y);
  }

  @Post("apply")
  apply(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(LeaveApplySchema)) body: z.infer<typeof LeaveApplySchema>,
  ) {
    return this.leave.apply(req.user.sub, {
      type: body.type as any,
      startDate: new Date(body.startDate),
      endDate: new Date(body.endDate),
      reason: body.reason,
    });
  }

  @Get("pending")
  @UseGuards(RolesGuard)
  @Roles("hod", "hr", "director", "super_admin")
  pendingForApproval(@Req() req: AuthedRequest) {
    return this.leave.listForApproval(req.user.sub, req.user.role, (req.user as any).companyId);
  }

  @Get("all")
  @UseGuards(RolesGuard)
  @Roles("hod", "hr", "director", "super_admin")
  listAll(@Req() req: AuthedRequest, @Query("year") year?: string, @Query("deptId") deptId?: string) {
    return this.leave.listAll(req.user.role, deptId ? Number(deptId) : undefined, year ? Number(year) : undefined);
  }

  @Post(":id/hod-decide")
  @UseGuards(RolesGuard)
  @Roles("hod", "super_admin")
  hodDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema)) body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    const action = body.decision === "approve" ? "hod_approved" : "hod_rejected";
    return this.leave.hodDecide(req.user.sub, id, action as any, body.remark, req.user.role);
  }

  @Post(":id/hr-decide")
  @UseGuards(RolesGuard)
  @Roles("hr", "director", "super_admin")
  hrDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema)) body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    // Clients send "approve" | "reject"; the leave status values are "approved" | "rejected".
    const action = body.decision === "approve" ? "approved" : "rejected";
    return this.leave.hrDecide(req.user.sub, id, action, body.remark);
  }

  @Post(":id/cancel")
  cancel(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.leave.cancel(req.user.sub, id);
  }

  @Get("admin/balance/:userId")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr")
  getBalanceForUser(
    @Param("userId", ParseIntPipe) userId: number,
    @Query("year") year?: string,
  ) {
    const y = year ? Number(year) : new Date().getFullYear();
    return this.leave.getBalance(userId, y);
  }

  @Get("admin/balances")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr")
  listBalances(@Req() req: AuthedRequest, @Query("year") year?: string) {
    const y = year ? Number(year) : new Date().getFullYear();
    return this.leave.listBalances(y, (req.user as any).companyId);
  }

  @Patch("admin/balances/:userId")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr")
  setBalance(
    @Req() req: AuthedRequest,
    @Param("userId", ParseIntPipe) userId: number,
    @Query("year") year: string,
    @Body() body: { casual?: number; sick?: number; earned?: number },
  ) {
    const y = year ? Number(year) : new Date().getFullYear();
    return this.leave.setBalance(req.user.role, userId, y, body);
  }
}
