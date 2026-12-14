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
import { NoticesService } from "./notices.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";

@Controller("notices")
@UseGuards(JwtAuthGuard)
export class NoticesController {
  constructor(private notices: NoticesService) {}

  @Post()
  create(@Req() req: AuthedRequest, @Body() body: any) {
    return this.notices.create(req.user.sub, {
      ...body,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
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
