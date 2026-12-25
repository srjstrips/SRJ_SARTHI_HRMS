import {
  Body, Controller, Delete, Get, Param, ParseIntPipe,
  Patch, Post, Req, UseGuards,
} from "@nestjs/common";
import { ProjectsService } from "./projects.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";

@Controller("projects")
@UseGuards(JwtAuthGuard)
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles("super_admin", "director", "hr", "hod") // employees can join projects, not create them
  create(@Req() req: AuthedRequest, @Body() body: any) {
    return this.projects.create(req.user.sub, {
      ...body,
      startDate: body.startDate ? new Date(body.startDate) : undefined,
      endDate: body.endDate ? new Date(body.endDate) : undefined,
    });
  }

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.projects.list(req.user.sub, req.user.role);
  }

  @Get(":id")
  getOne(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.projects.getOne(id, req.user.sub, req.user.role);
  }

  @Patch(":id")
  update(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number, @Body() body: any) {
    return this.projects.update(id, req.user.sub, req.user.role, body);
  }

  @Delete(":id")
  delete(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.projects.delete(id, req.user.sub, req.user.role);
  }

  @Post(":id/members")
  addMember(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: { userId: number; role?: string },
  ) {
    return this.projects.addMember(id, req.user.sub, req.user.role, body.userId, body.role);
  }

  @Delete(":id/members/:userId")
  removeMember(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("userId", ParseIntPipe) userId: number,
  ) {
    return this.projects.removeMember(id, req.user.sub, req.user.role, userId);
  }

  @Post(":id/updates")
  addUpdate(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: { content: string; progress?: number },
  ) {
    return this.projects.addUpdate(id, req.user.sub, body.content, body.progress);
  }

  @Post(":id/decisions")
  addDecision(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body("decision") decision: string,
  ) {
    return this.projects.addDecision(id, req.user.sub, decision);
  }
}
