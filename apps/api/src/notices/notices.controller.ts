import {
  Body,
  Controller,
  BadRequestException,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { NoticesService } from "./notices.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";
import { Role } from "@sarthi/shared";

@Controller("notices")
@UseGuards(JwtAuthGuard)
export class NoticesController {
  constructor(private notices: NoticesService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD)
  create(@Req() req: AuthedRequest, @Body() body: any) {
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (!title || !content) throw new BadRequestException("Title and content are required");
    const roles = Object.values(Role) as string[];
    if (body.targetRole && !roles.includes(body.targetRole)) {
      throw new BadRequestException("Invalid target role");
    }
    let expiresAt: Date | undefined;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
      if (Number.isNaN(expiresAt.getTime())) throw new BadRequestException("Invalid expiry date");
    }
    return this.notices.create(req.user.sub, {
      title,
      content,
      targetRole: body.targetRole || undefined,
      targetDeptId: body.targetDeptId ? Number(body.targetDeptId) : undefined,
      targetSubDeptId: body.targetSubDeptId ? Number(body.targetSubDeptId) : undefined,
      expiresAt,
    });
  }

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.notices.list(
      req.user.sub,
      req.user.role,
      (req.user as any).deptId,
      (req.user as any).subDeptId,
    );
  }

  @Get(":id")
  getOne(@Param("id", ParseIntPipe) id: number) {
    return this.notices.getOne(id);
  }

  @Post(":id/comments")
  addComment(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body("content") content: string,
  ) {
    return this.notices.addComment(id, req.user.sub, content);
  }

  @Delete("comments/:commentId")
  deleteComment(
    @Req() req: AuthedRequest,
    @Param("commentId", ParseIntPipe) commentId: number,
  ) {
    return this.notices.deleteComment(commentId, req.user.sub, req.user.role);
  }

  @Post(":id/like")
  toggleLike(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.toggleLike(id, req.user.sub);
  }

  @Delete(":id")
  delete(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.delete(id, req.user.sub, req.user.role);
  }
}
