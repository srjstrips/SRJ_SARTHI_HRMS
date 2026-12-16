import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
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
  pendingForApproval(@Req() req: AuthedRequest) {
    return this.leave.listForApproval(req.user.sub, req.user.role, (req.user as any).companyId);
  }

  @Get("all")
  listAll(@Req() req: AuthedRequest, @Query("year") year?: string, @Query("deptId") deptId?: string) {
    return this.leave.listAll(req.user.role, deptId ? Number(deptId) : undefined, year ? Number(year) : undefined);
  }

  @Post(":id/hod-decide")
  hodDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema)) body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    const action = body.decision === "approve" ? "hod_approved" : "hod_rejected";
    return this.leave.hodDecide(req.user.sub, id, action as any, body.remark);
  }

  @Post(":id/hr-decide")
  hrDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema)) body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    return this.leave.hrDecide(req.user.sub, id, body.decision as any, body.remark);
  }

  @Post(":id/cancel")
  cancel(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.leave.cancel(req.user.sub, id);
  }
}
