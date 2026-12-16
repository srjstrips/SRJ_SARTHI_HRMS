import {
  Body, Controller, Delete, Get, Param, ParseIntPipe,
  Post, Query, UseGuards,
} from "@nestjs/common";
import { MastersService } from "./masters.service";
import { JwtAuthGuard } from "../auth/jwt.guard";
import { Public } from "../auth/public.decorator";
import { Roles, RolesGuard } from "../auth/roles.guard";

@Controller("masters")
@UseGuards(JwtAuthGuard)
export class MastersController {
  constructor(private masters: MastersService) {}

  // ── Companies ────────────────────────────────────────────────────────────
  @Get("companies")
  @Public()
  companies() {
    return this.masters.listCompanies();
  }

  @Post("companies")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  createCompany(@Body() body: { name: string; shortName?: string }) {
    return this.masters.createCompany(body.name, body.shortName);
  }

  @Delete("companies/:id")
  @UseGuards(RolesGuard)
  @Roles("super_admin")
  deleteCompany(@Param("id", ParseIntPipe) id: number) {
    return this.masters.deleteCompany(id);
  }

  // ── Departments ──────────────────────────────────────────────────────────
  @Get("departments")
  @Public()
  departments(@Query("companyId") companyId?: string) {
    return this.masters.listDepartments(companyId ? Number(companyId) : undefined);
  }

  @Post("departments")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  createDepartment(@Body() body: { name: string; companyId: number }) {
    return this.masters.createDepartment(body.name, body.companyId);
  }

  @Delete("departments/:id")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  deleteDepartment(@Param("id", ParseIntPipe) id: number) {
    return this.masters.deleteDepartment(id);
  }

  // ── Sub-Departments ──────────────────────────────────────────────────────
  @Get("sub-departments")
  subDepartments(@Query("departmentId", ParseIntPipe) departmentId: number) {
    return this.masters.listSubDepartments(departmentId);
  }

  @Post("sub-departments")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  createSubDepartment(@Body() body: { name: string; departmentId: number }) {
    return this.masters.createSubDepartment(body.name, body.departmentId);
  }

  @Delete("sub-departments/:id")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  deleteSubDepartment(@Param("id", ParseIntPipe) id: number) {
    return this.masters.deleteSubDepartment(id);
  }

  // ── Designations ─────────────────────────────────────────────────────────
  @Get("designations")
  designations() {
    return this.masters.listDesignations();
  }

  @Post("designations")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  createDesignation(@Body() body: { name: string }) {
    return this.masters.createDesignation(body.name);
  }

  @Delete("designations/:id")
  @UseGuards(RolesGuard)
  @Roles("super_admin", "hr")
  deleteDesignation(@Param("id", ParseIntPipe) id: number) {
    return this.masters.deleteDesignation(id);
  }

  // ── HOD for sub-dept ─────────────────────────────────────────────────────
  @Get("sub-departments/:id/hod")
  hod(@Param("id", ParseIntPipe) id: number) {
    return this.masters.hodForSubDepartment(id);
  }
}
