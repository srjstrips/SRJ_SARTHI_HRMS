import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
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
  me(@Req() req: AuthedRequest) {
    return this.leave.myList(req.user.sub);
  }

  @Get("balance")
  balance(@Req() req: AuthedRequest) {
    return this.leave.myBalance(req.user.sub);
  }

  @Post("apply")
  apply(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(LeaveApplySchema)) body: z.infer<typeof LeaveApplySchema>,
  ) {
    return this.leave.apply(req.user, body);
  }

  @Get("pending/hod")
  pendingHod(@Req() req: AuthedRequest) {
    return this.leave.pendingForHod(req.user);
  }

  @Get("pending/hr")
  pendingHr() {
    return this.leave.pendingForHr();
  }

  @Post(":id/hod-decide")
  hodDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema))
    body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    return this.leave.hodDecide(req.user, id, body.decision, body.remark);
  }

  @Post(":id/hr-decide")
  hrDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(LeaveDecisionSchema))
    body: z.infer<typeof LeaveDecisionSchema>,
  ) {
    return this.leave.hrDecide(req.user, id, body.decision, body.remark);
  }

  @Post(":id/cancel")
  cancel(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.leave.cancel(req.user, id);
  }
}
