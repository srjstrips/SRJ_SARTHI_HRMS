import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { ChatService } from "./chat.service";
import { CreateRoomSchema } from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

const AddMemberSchema = z.object({ userId: z.number().int().positive() });

@Controller("chat")
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private chat: ChatService) {}

  @Get("rooms")
  rooms(@Req() req: AuthedRequest) {
    return this.chat.myRooms(req.user.sub);
  }

  @Post("rooms")
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(CreateRoomSchema)) body: z.infer<typeof CreateRoomSchema>,
  ) {
    return this.chat.createRoom(req.user.sub, body.memberIds, body.name);
  }

  @Get("rooms/:id/messages")
  history(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Query("before") before?: string,
  ) {
    return this.chat.history(req.user.sub, id, before ? Number(before) : undefined);
  }

  @Post("rooms/:id/read")
  markRead(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.chat.markRead(req.user.sub, id);
  }

  @Post("rooms/:id/members")
  addMember(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AddMemberSchema)) body: z.infer<typeof AddMemberSchema>,
  ) {
    return this.chat.addMember(req.user.sub, id, body.userId);
  }

  @Delete("messages/:id")
  deleteMsg(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.chat.softDeleteMessage(req.user.sub, id);
  }
}
