import {
  Body, Controller, Delete, Get, Param, ParseIntPipe,
  Patch, Post, Query, Req, UploadedFile,
  UseGuards, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { UsersService } from "./users.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";
import { Role } from "@sarthi/shared";
import * as XLSX from "xlsx";

@Controller("users")
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private users: UsersService) {}

  @Get("me")
  me(@Req() req: AuthedRequest) {
    return this.users.me(req.user.sub);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.HR)
  create(@Req() req: AuthedRequest, @Body() body: any) {
    return this.users.create(req.user.role, body);
  }

  /** Everyone in my own department (any role may call this). */
  @Get("team")
  team(@Req() req: AuthedRequest) {
    return this.users.team(req.user.sub);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD)
  list(@Req() req: AuthedRequest, @Query() q: any) {
    return this.users.list({
      status: q.status,
      role: q.role,
      deptId: q.deptId ? Number(q.deptId) : undefined,
      search: q.search,
    }, req.user.role, req.user.sub, (req.user as any).companyId);
  }

  @Get(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD)
  getOne(@Param("id", ParseIntPipe) id: number) {
    return this.users.getOne(id);
  }

  @Patch(":id")
  update(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number, @Body() body: any) {
    return this.users.update(req.user.sub, req.user.role, id, body);
  }

  @Post(":id/deactivate")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.HR)
  deactivate(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.users.deactivate(req.user.role, id);
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR)
  deleteEmployee(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.users.deleteEmployee(req.user.role, req.user.sub, id, (req.user as any).companyId);
  }

  @Post("me/change-password")
  changePassword(
    @Req() req: AuthedRequest,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    return this.users.changePassword(req.user.sub, body.currentPassword, body.newPassword);
  }

  @Post(":id/reset-password")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.HR)
  resetPassword(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body("newPassword") newPassword: string,
  ) {
    return this.users.resetPassword(req.user.role, id, newPassword);
  }

  @Get(":id/change-history")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.HR, Role.DIRECTOR)
  changeHistory(@Param("id", ParseIntPipe) id: number) {
    return this.users.getChangeHistory(id);
  }

  @Post("bulk-import")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.HR)
  @UseInterceptors(FileInterceptor("file"))
  async bulkImport(@Req() req: AuthedRequest, @UploadedFile() file: Express.Multer.File) {
    const workbook = XLSX.read(file.buffer, { type: "buffer", cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows: any[] = XLSX.utils.sheet_to_json(sheet);
    return this.users.bulkImport(req.user.role, rows);
  }

  @Get("signups/pending")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN) // legacy route; approvers use /signup/* (department scoped)
  listPending() {
    return this.users.listPendingSignups();
  }

  @Post("signups/:id/approve")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN) // legacy route; approvers use /signup/* (department scoped)
  approve(@Param("id", ParseIntPipe) id: number) {
    return this.users.approveSignup(id);
  }

  @Post("signups/:id/reject")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN) // legacy route; approvers use /signup/* (department scoped)
  reject(@Param("id", ParseIntPipe) id: number) {
    return this.users.rejectSignup(id);
  }
}
