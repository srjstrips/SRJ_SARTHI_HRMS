import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { UsersService } from "./users.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";
import { Role } from "@sarthi/shared";

@Controller("users")
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private users: UsersService) {}

  @Get("me")
  me(@Req() req: AuthedRequest) {
    return this.users.me(req.user.sub);
  }

  @Get("signups/pending")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR)
  listPending() {
    return this.users.listPendingSignups();
  }

  @Post("signups/:id/approve")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR)
  approve(@Param("id", ParseIntPipe) id: number) {
    return this.users.approveSignup(id);
  }

  @Post("signups/:id/reject")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR)
  reject(@Param("id", ParseIntPipe) id: number) {
    return this.users.rejectSignup(id);
  }
}
