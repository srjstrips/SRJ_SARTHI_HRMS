import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { SopService } from "./sop.service";
import { SopPdfService } from "./sop.pdf.service";
import { SopCreateSchema, SopStatus } from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

const DecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  remark: z.string().max(2000).optional(),
  signature: z.record(z.unknown()).optional(),
});

const ImportSchema = z.object({
  title: z.string().min(1).max(500),
  department: z.string().min(1).max(120),
  sopNo: z.string().min(1).max(60),
  pdfKey: z.string().min(1).max(500),
});

const CreateBody = SopCreateSchema.extend({
  submit: z.boolean().default(false),
});

@Controller("sops")
@UseGuards(JwtAuthGuard)
export class SopController {
  constructor(
    private sop: SopService,
    private pdf: SopPdfService,
  ) {}

  @Get(":id/pdf")
  async pdfDownload(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const sop = await this.sop.get(req.user, id);
    const buffer = await this.pdf.render(sop as any);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="SOP-${sop.sopNo || id}.pdf"`,
    );
    res.send(buffer);
  }

  @Get()
  list(@Req() req: AuthedRequest, @Query("status") status?: string) {
    const valid = status && Object.values(SopStatus).includes(status as any)
      ? (status as any)
      : undefined;
    return this.sop.list(req.user, { status: valid });
  }

  @Get(":id")
  get(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.sop.get(req.user, id);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(CreateBody)) body: z.infer<typeof CreateBody>,
  ) {
    const { submit, ...rest } = body;
    return this.sop.create(req.user.sub, rest, submit);
  }

  @Post("import")
  importFile(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(ImportSchema)) body: z.infer<typeof ImportSchema>,
  ) {
    return this.sop.importFile(req.user.sub, body);
  }

  @Patch(":id")
  update(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(SopCreateSchema.partial()))
    body: Partial<z.infer<typeof SopCreateSchema>>,
  ) {
    return this.sop.update(req.user, id, body);
  }

  @Post(":id/hod-decision")
  hodDecision(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(DecisionSchema)) body: z.infer<typeof DecisionSchema>,
  ) {
    return this.sop.hodDecision(req.user, id, body.decision, body.remark, body.signature);
  }

  @Post(":id/director-decision")
  directorDecision(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(DecisionSchema)) body: z.infer<typeof DecisionSchema>,
  ) {
    return this.sop.directorDecision(req.user, id, body.decision, body.remark, body.signature);
  }

  @Delete(":id")
  remove(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.sop.remove(req.user, id);
  }
}
