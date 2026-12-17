import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class MastersService {
  constructor(private prisma: PrismaService) {}

  // ── Companies ────────────────────────────────────────────────────────────
  listCompanies() {
    return this.prisma.company.findMany({
      select: { id: true, name: true, shortName: true },
      orderBy: { name: "asc" },
    });
  }

  createCompany(name: string, shortName?: string) {
    return this.prisma.company.create({ data: { name, shortName } });
  }

  async deleteCompany(id: number) {
    await this.prisma.company.delete({ where: { id } });
    return { success: true };
  }

  // ── Departments ──────────────────────────────────────────────────────────
  listDepartments(companyId?: number) {
    return this.prisma.department.findMany({
      where: companyId ? { companyId } : undefined,
      select: {
        id: true,
        name: true,
        companyId: true,
        subDepartments: { select: { id: true, name: true } },
      },
      orderBy: { name: "asc" },
    });
  }

  createDepartment(name: string, companyId: number) {
    return this.prisma.department.create({ data: { name, companyId } });
  }

  async deleteDepartment(id: number) {
    await this.prisma.department.delete({ where: { id } });
    return { success: true };
  }

  // ── Sub-Departments ──────────────────────────────────────────────────────
  listSubDepartments(departmentId: number) {
    return this.prisma.subDepartment.findMany({
      where: { departmentId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  createSubDepartment(name: string, departmentId: number) {
    return this.prisma.subDepartment.create({ data: { name, departmentId } });
  }

  async deleteSubDepartment(id: number) {
    await this.prisma.subDepartment.delete({ where: { id } });
    return { success: true };
  }

  // ── Designations ─────────────────────────────────────────────────────────
  listDesignations() {
    return this.prisma.designation.findMany({ orderBy: { name: "asc" } });
  }

  createDesignation(name: string) {
    return this.prisma.designation.create({ data: { name } });
  }

  async deleteDesignation(id: number) {
    await this.prisma.designation.delete({ where: { id } });
    return { success: true };
  }

  // ── HOD for sub-dept ─────────────────────────────────────────────────────
  async hodForSubDepartment(subDepartmentId: number) {
    const rows = await this.prisma.hodSubDepartment.findMany({
      where: { subDepartmentId },
      include: { hodUser: { select: { id: true, name: true } } },
    });
    return rows.map((r) => r.hodUser);
  }

  // ── Company assignments ───────────────────────────────────────────────────
  listCompanyAssignments(companyId: number) {
    return this.prisma.companyUserMap.findMany({
      where: { companyId },
      include: { user: { select: { id: true, name: true, username: true, role: true } } },
      orderBy: { userId: "asc" },
    });
  }

  async assignUserToCompany(userId: number, companyId: number) {
    return this.prisma.companyUserMap.upsert({
      where: { companyId_userId: { companyId, userId } },
      create: { companyId, userId },
      update: {},
    });
  }

  async removeUserFromCompany(userId: number, companyId: number) {
    await this.prisma.companyUserMap.delete({
      where: { companyId_userId: { companyId, userId } },
    });
    return { success: true };
  }

  // ── HOD sub-department assignments ───────────────────────────────────────
  listHodAssignments() {
    return this.prisma.hodSubDepartment.findMany({
      include: {
        hodUser: { select: { id: true, name: true, username: true } },
        subDepartment: { select: { id: true, name: true, department: { select: { id: true, name: true } } } },
      },
      orderBy: { hodUserId: "asc" },
    });
  }

  async assignHodToSubDepartment(hodUserId: number, subDepartmentId: number) {
    return this.prisma.hodSubDepartment.upsert({
      where: { subDepartmentId_hodUserId: { hodUserId, subDepartmentId } },
      create: { hodUserId, subDepartmentId },
      update: {},
    });
  }

  async removeHodFromSubDepartment(hodUserId: number, subDepartmentId: number) {
    await this.prisma.hodSubDepartment.delete({
      where: { subDepartmentId_hodUserId: { hodUserId, subDepartmentId } },
    });
    return { success: true };
  }
}
