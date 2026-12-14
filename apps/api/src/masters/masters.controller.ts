import { Controller, Get, Param, ParseIntPipe, Query } from "@nestjs/common";
import { MastersService } from "./masters.service";

@Controller("masters")
export class MastersController {
  constructor(private masters: MastersService) {}

  @Get("companies")
  companies() {
    return this.masters.listCompanies();
  }

  @Get("departments")
  departments(@Query("companyId", ParseIntPipe) companyId: number) {
    return this.masters.listDepartments(companyId);
  }

  @Get("sub-departments")
  subDepartments(@Query("departmentId", ParseIntPipe) departmentId: number) {
    return this.masters.listSubDepartments(departmentId);
  }

  @Get("designations")
  designations() {
    return this.masters.listDesignations();
  }

  @Get("sub-departments/:id/hod")
  hod(@Param("id", ParseIntPipe) id: number) {
    return this.masters.hodForSubDepartment(id);
  }
}
