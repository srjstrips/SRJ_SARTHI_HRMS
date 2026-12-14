import {
  Body,
  Controller,
  Delete,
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
import { TasksService } from "./tasks.service";
import { TaskCreateSchema, TaskUpdateSchema } from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

const ScopeSchema = z.enum(["mine", "assigned_by_me", "team", "all"]);

@Controller("tasks")
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private tasks: TasksService) {}

  @Get()
  list(
    @Req() req: AuthedRequest,
    @Query("scope") scope?: string,
  ) {
    const s = ScopeSchema.safeParse(scope ?? "mine");
    return this.tasks.list(req.user, s.success ? s.data : "mine");
  }

  @Get("stats")
  stats(@Req() req: AuthedRequest) {
    return this.tasks.stats(req.user.sub);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(TaskCreateSchema)) body: z.infer<typeof TaskCreateSchema>,
  ) {
    return this.tasks.create(req.user, body);
  }

  @Patch(":id")
  update(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(TaskUpdateSchema)) body: z.infer<typeof TaskUpdateSchema>,
  ) {
    return this.tasks.update(req.user, id, body);
  }

  @Delete(":id")
  remove(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.tasks.remove(req.user, id);
  }
}
