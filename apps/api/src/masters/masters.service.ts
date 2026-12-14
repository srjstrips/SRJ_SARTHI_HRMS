import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class MastersService {
  constructor(private prisma: PrismaService) {}

  listCompanies() {
    return this.prisma.company.findMany({
      select: { id: true, name: true, shortName: true },
      orderBy: { name: "asc" },
    });
  }

  listDepartments(companyId: number) {
    return this.prisma.department.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        subDepartments: { select: { id: true, name: true } },
      },
      orderBy: { name: "asc" },
    });
  }

  listSubDepartments(departmentId: number) {
    return this.prisma.subDepartment.findMany({
      where: { departmentId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  listDesignations() {
    return this.prisma.designation.findMany({ orderBy: { name: "asc" } });
  }

  async hodForSubDepartment(subDepartmentId: number) {
    const rows = await this.prisma.hodSubDepartment.findMany({
      where: { subDepartmentId },
      include: { hodUser: { select: { id: true, name: true } } },
    });
    return rows.map((r) => r.hodUser);
  }
}
