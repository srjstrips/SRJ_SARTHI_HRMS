import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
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

  // Anyone may ask: the list holds only what this person may approve (leave approvers can have any role).
  @Get("pending")
  pendingForApproval(@Req() req: AuthedRequest) {
    return this.leave.listForApproval(req.user.sub, req.user.role, (req.user as any).companyId);
  }

  @Get("all")
  @UseGuards(RolesGuard)
  @Roles("hod", "hr", "director", "super_admin")
  listAll(@Req() req: AuthedRequest, @Query("year") year?: string, @Query("deptId") deptId?: string) {
    return this.leave.listAll(req.user.role, deptId ? Number(deptId) : undefined, year ? Number(year) : undefined);
  }

  // First approval. Who may decide is checked in the service (HOD rule or the department's leave approvers).
  @Post(":id/hod-decide")
  hodDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema)) body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    const action = body.decision === "approve" ? "hod_approved" : "hod_rejected";
    return this.leave.hodDecide(req.user.sub, id, action as any, body.remark, req.user.role);
  }

  // Final approval. Who may decide is checked in the service (HR/director rule or the department's leave approvers).
  @Post(":id/hr-decide")
  hrDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema)) body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    // Clients send "approve" | "reject"; the leave status values are "approved" | "rejected".
    const action = body.decision === "approve" ? "approved" : "rejected";
    return this.leave.hrDecide(req.user.sub, id, action, body.remark, req.user.role, (req.user as any).companyId);
  }

  // ── Super admin: who approves leave for which departments ──────────────

  @Get("approvers")
  @UseGuards(RolesGuard)
  @Roles("super_admin")
  listApprovers() {
    return this.leave.listApprovers();
  }

  /** Replace a person's departments for both levels. Both lists empty removes them. */
  @Put("approvers/:userId")
  @UseGuards(RolesGuard)
  @Roles("super_admin")
  setApprover(
    @Param("userId", ParseIntPipe) userId: number,
    @Body() body: { level1?: number[]; level2?: number[] },
  ) {
    return this.leave.setApprover(userId, Array.isArray(body?.level1) ? body.level1 : [], Array.isArray(body?.level2) ? body.level2 : []);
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

  // ── HR: leave quota rules per department + designation ─────────────────

  @Get("admin/quota-rules")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr")
  listQuotaRules(@Query("deptId") deptId?: string) {
    return this.leave.listQuotaRules(deptId ? Number(deptId) : undefined);
  }

  @Put("admin/quota-rules")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr")
  setQuotaRule(
    @Req() req: AuthedRequest,
    @Body() body: { departmentId: number; designation: string; casual?: number; sick?: number; earned?: number },
  ) {
    return this.leave.setQuotaRule(req.user.role, body);
  }

  @Post("admin/quota-rules/:id/delete")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr")
  deleteQuotaRule(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.leave.deleteQuotaRule(req.user.role, id);
  }
}
