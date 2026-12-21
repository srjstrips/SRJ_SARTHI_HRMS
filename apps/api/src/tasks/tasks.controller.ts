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
import { TasksService } from "./tasks.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";

@Controller("tasks")
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private tasks: TasksService) {}

  @Post()
  create(@Req() req: AuthedRequest, @Body() body: any) {
    return this.tasks.create(req.user.sub, req.user.role, {
      ...body,
      dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
    });
  }

  @Get("kanban")
  kanban(@Req() req: AuthedRequest) {
    return this.tasks.getKanban(req.user.sub);
  }

  @Get("stats")
  stats(@Req() req: AuthedRequest) {
    return this.tasks.getStats(req.user.sub);
  }

  /** People the logged-in user may assign a task to (empty for employees). */
  @Get("assignees")
  assignees(@Req() req: AuthedRequest) {
    return this.tasks.listAssignees(req.user.sub, req.user.role);
  }

  @Get("settings")
  settings() {
    return this.tasks.getSettings();
  }

  @Patch("settings")
  @UseGuards(RolesGuard)
  @Roles("super_admin")
  updateSettings(@Body() body: { hodAssignScope?: string }) {
    return this.tasks.setSettings(body);
  }

  @Get()
  list(@Req() req: AuthedRequest, @Query() q: any) {
    return this.tasks.listForUser(req.user.sub, {
      status: q.status,
      taskType: q.taskType,
      scope: q.scope,
      role: req.user.role,
    });
  }

  @Get("dept/:deptId")
  listByDept(@Param("deptId", ParseIntPipe) deptId: number, @Query() q: any) {
    return this.tasks.listForDept(deptId, { status: q.status });
  }

  @Get(":id")
  getOne(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.tasks.getOne(req.user.sub, req.user.role, id);
  }

  @Patch(":id")
  update(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: any,
  ) {
    return this.tasks.update(req.user.sub, req.user.role, id, body);
  }

  @Patch(":id/status")
  updateStatus(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body("status") status: any,
  ) {
    return this.tasks.updateStatus(req.user.sub, req.user.role, id, status);
  }

  @Delete(":id")
  delete(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.tasks.delete(req.user.sub, req.user.role, id);
  }

  // Subtasks
  @Post(":id/subtasks")
  addSubtask(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body("title") title: string,
  ) {
    return this.tasks.addSubtask(req.user.sub, id, title);
  }

  @Patch("subtasks/:subtaskId/status")
  updateSubtaskStatus(
    @Req() req: AuthedRequest,
    @Param("subtaskId", ParseIntPipe) subtaskId: number,
    @Body("status") status: any,
  ) {
    return this.tasks.updateSubtaskStatus(req.user.sub, subtaskId, status);
  }
}
