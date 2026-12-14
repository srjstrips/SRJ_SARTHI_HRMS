import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { ComplaintsService } from "./complaints.service";
import {
  ComplaintCreateSchema,
  ComplaintStatusSchema,
} from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

const GrantSchema = z.object({
  grantedToId: z.number().int().positive(),
});

@Controller("complaints")
@UseGuards(JwtAuthGuard)
export class ComplaintsController {
  constructor(private complaints: ComplaintsService) {}

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.complaints.list(req.user);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(ComplaintCreateSchema))
    body: z.infer<typeof ComplaintCreateSchema>,
  ) {
    return this.complaints.create(req.user, body);
  }

  @Post(":id/status")
  setStatus(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ComplaintStatusSchema))
    body: z.infer<typeof ComplaintStatusSchema>,
  ) {
    return this.complaints.setStatus(req.user, id, body.status);
  }

  @Post(":id/access")
  grant(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(GrantSchema)) body: z.infer<typeof GrantSchema>,
  ) {
    return this.complaints.grantAccess(req.user, id, body.grantedToId);
  }

  @Delete(":id/access/:userId")
  revoke(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("userId", ParseIntPipe) userId: number,
  ) {
    return this.complaints.revokeAccess(req.user, id, userId);
  }
}
