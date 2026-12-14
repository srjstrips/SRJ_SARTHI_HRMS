import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { ChecklistService } from "./checklist.service";
import {
  ChecklistTemplateCreateSchema,
  ChecklistTickSchema,
} from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

@Controller("checklists")
@UseGuards(JwtAuthGuard)
export class ChecklistController {
  constructor(private checklist: ChecklistService) {}

  @Get()
  myTemplates(@Req() req: AuthedRequest) {
    return this.checklist.templatesForUser(req.user);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(ChecklistTemplateCreateSchema))
    body: z.infer<typeof ChecklistTemplateCreateSchema>,
  ) {
    return this.checklist.createTemplate(req.user, body);
  }

  @Patch(":id/archive")
  archive(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.checklist.archiveTemplate(req.user, id);
  }

  @Get(":id/run")
  myRun(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.checklist.myRun(req.user, id);
  }

  @Post(":id/tick")
  tick(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ChecklistTickSchema))
    body: z.infer<typeof ChecklistTickSchema>,
  ) {
    return this.checklist.tick(req.user, id, body.itemId, body.checked, body.note);
  }

  @Get(":id/team")
  team(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.checklist.teamProgress(req.user, id);
  }
}
