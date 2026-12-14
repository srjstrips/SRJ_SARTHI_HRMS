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
import { NoticesService } from "./notices.service";
import { NoticeCreateSchema, NoticeUpdateSchema } from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

@Controller("notices")
@UseGuards(JwtAuthGuard)
export class NoticesController {
  constructor(private notices: NoticesService) {}

  @Get()
  feed(@Req() req: AuthedRequest) {
    return this.notices.feed(req.user);
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(NoticeCreateSchema)) body: z.infer<typeof NoticeCreateSchema>,
  ) {
    return this.notices.create(req.user, body);
  }

  @Patch(":id")
  update(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(NoticeUpdateSchema)) body: z.infer<typeof NoticeUpdateSchema>,
  ) {
    return this.notices.update(req.user, id, body);
  }

  @Delete(":id")
  remove(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.remove(req.user, id);
  }
}
