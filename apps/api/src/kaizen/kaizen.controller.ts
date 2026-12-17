import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { KaizenService } from "./kaizen.service";
import { KaizenCreateSchema } from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

const AttachmentSchema = z.object({
  key: z.string().min(1).max(500),
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(200),
  size: z.number().int().positive(),
});

const ExternalSchema = z.object({
  name: z.string().min(1).max(120),
  role: z.string().max(120).optional(),
  email: z.string().email().optional(),
});

const CreateBody = KaizenCreateSchema.extend({
  attachments: z.array(AttachmentSchema).max(10).default([]),
  externals: z.array(ExternalSchema).max(10).default([]),
});

const VisibilitySchema = z.object({
  visibility: z.enum(["private", "team", "public"]),
});

@Controller("kaizen")
@UseGuards(JwtAuthGuard)
export class KaizenController {
  constructor(private kaizen: KaizenService) {}

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.kaizen.list(req.user);
  }

  @Get("team-candidates")
  candidates(@Req() req: AuthedRequest) {
    return this.kaizen.teamCandidates(req.user);
  }

  @Get(":id")
  get(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.kaizen.get(req.user, id);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(CreateBody)) body: z.infer<typeof CreateBody>,
  ) {
    const { attachments, externals, ...rest } = body;
    return this.kaizen.create(req.user.sub, rest, attachments, externals);
  }

  @Patch(":id")
  update(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(KaizenCreateSchema.partial()))
    body: Partial<z.infer<typeof KaizenCreateSchema>>,
  ) {
    return this.kaizen.update(req.user, id, body);
  }

  @Post(":id/visibility")
  setVisibility(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(VisibilitySchema)) body: z.infer<typeof VisibilitySchema>,
  ) {
    return this.kaizen.setVisibility(req.user, id, body.visibility);
  }

  @Post(":id/hod-decide")
  hodDecide(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(z.object({ approved: z.boolean(), remark: z.string().optional() })))
    body: { approved: boolean; remark?: string },
  ) {
    const action = body.approved ? "hod_approved" : "hod_rejected";
    return this.kaizen.hodDecide(req.user.sub, id, action, body.remark);
  }

  @Post(":id/director-approve")
  directorApprove(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(z.object({ approved: z.boolean(), remark: z.string().optional() })))
    body: { approved: boolean; remark?: string },
  ) {
    return this.kaizen.directorDecide(req.user, id, body.approved, body.remark);
  }

  @Delete(":id")
  remove(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.kaizen.remove(req.user, id);
  }
}
