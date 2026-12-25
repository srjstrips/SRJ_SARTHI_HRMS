import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { LeaveType, LeaveStatus } from "@prisma/client";

@Injectable()
export class LeaveService {
  constructor(private prisma: PrismaService) {}

  // ─── Apply ──────────────────────────────────────────────────────────────────

  async apply(userId: number, dto: {
    type: LeaveType;
    startDate: Date;
    endDate: Date;
    reason: string;
  }) {
    if (dto.endDate < dto.startDate) {
      throw new BadRequestException("End date must be on or after start date");
    }

    // Duplicate date guard
    const overlap = await this.prisma.leaveApplication.count({
      where: {
        userId,
        status: { notIn: ["rejected", "cancelled"] },
        OR: [
          { startDate: { lte: dto.endDate }, endDate: { gte: dto.startDate } },
        ],
      },
    });
    if (overlap > 0) {
      throw new BadRequestException("You already have a leave application overlapping these dates");
    }

    const days = this.countDays(dto.startDate, dto.endDate);

    // Check balance
    const year = dto.startDate.getFullYear();
    const balance = await this.getOrCreateBalance(userId, year);
    const available = Number((balance as any)[dto.type] ?? 0);
    if (dto.type !== "unpaid" && available < days) {
      throw new BadRequestException(`Insufficient ${dto.type} leave balance (available: ${available}, requested: ${days})`);
    }

    return this.prisma.leaveApplication.create({
      data: {
        userId,
        type: dto.type,
        startDate: dto.startDate,
        endDate: dto.endDate,
        days,
        reason: dto.reason,
        status: "pending",
      },
    });
  }

  // ─── HOD Decision ───────────────────────────────────────────────────────────

  async hodDecide(hodUserId: number, applicationId: number, action: "hod_approved" | "hod_rejected", remark?: string, actorRole?: string) {
    const app = await this.findOrFail(applicationId);
    if (app.status !== "pending") {
      throw new BadRequestException("Application is not in pending state");
    }

    // HOD may decide only for their own department (Super admin may decide any).
    if (actorRole !== "super_admin") {
      const employee = await this.prisma.user.findUnique({
        where: { id: app.userId },
        select: { subDepartmentId: true, departmentId: true },
      });
      if (employee?.subDepartmentId) {
        const manages = await this.prisma.hodSubDepartment.findFirst({
          where: { hodUserId, subDepartmentId: employee.subDepartmentId },
        });
        if (!manages) throw new ForbiddenException("Not your department");
      } else {
        // No sub-department on the employee: the HOD must be in the same department.
        const hod = await this.prisma.user.findUnique({ where: { id: hodUserId }, select: { departmentId: true } });
        if (!hod?.departmentId || hod.departmentId !== employee?.departmentId) {
          throw new ForbiddenException("Not your department");
        }
      }
    }

    return this.prisma.leaveApplication.update({
      where: { id: applicationId },
      data: { status: action, hodId: hodUserId, hodRemark: remark, hodDecidedAt: new Date() },
    });
  }

  // ─── HR / Admin Final Decision ──────────────────────────────────────────────

  async hrDecide(hrUserId: number, applicationId: number, action: "approved" | "rejected", remark?: string) {
    const app = await this.findOrFail(applicationId);
    if (app.status !== "hod_approved" && app.status !== "pending") {
      throw new BadRequestException("Application must be HOD-approved or pending before HR decision");
    }

    const updated = await this.prisma.leaveApplication.update({
      where: { id: applicationId },
      data: {
        status: action as LeaveStatus,
        hrId: hrUserId,
        hrRemark: remark,
        hrDecidedAt: new Date(),
      },
    });

    // Deduct balance only on final approval
    if (action === "approved" && app.type !== "unpaid") {
      const year = app.startDate.getFullYear();
      await this.getOrCreateBalance(app.userId, year);
      await this.prisma.leaveBalance.update({
        where: { userId_year: { userId: app.userId, year } },
        data: { [app.type]: { decrement: Number(app.days) } },
      });
    }

    return updated;
  }

  // ─── Cancel ─────────────────────────────────────────────────────────────────

  async cancel(userId: number, applicationId: number) {
    const app = await this.findOrFail(applicationId);
    if (app.userId !== userId) throw new ForbiddenException();
    if (!["pending", "hod_approved"].includes(app.status)) {
      throw new BadRequestException("Cannot cancel at this stage");
    }
    return this.prisma.leaveApplication.update({
      where: { id: applicationId },
      data: { status: "cancelled" },
    });
  }

  // ─── List ───────────────────────────────────────────────────────────────────

  async list(userId: number, filters: { status?: LeaveStatus; year?: number }) {
    return this.prisma.leaveApplication.findMany({
      where: {
        userId,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.year ? { startDate: { gte: new Date(`${filters.year}-01-01`), lt: new Date(`${filters.year + 1}-01-01`) } } : {}),
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async listForApproval(hodOrHrUserId: number, role: string, companyId?: number) {
    if (role === "hod" || role === "sub_hod") {
      const subs = await this.prisma.hodSubDepartment.findMany({
        where: { hodUserId: hodOrHrUserId },
        select: { subDepartmentId: true },
      });
      const subIds = subs.map((s) => s.subDepartmentId);
      const me = await this.prisma.user.findUnique({ where: { id: hodOrHrUserId }, select: { departmentId: true } });
      // Same rule as hodDecide: own sub-departments, plus own-department staff with no sub-department.
      const scope = [
        { subDepartmentId: { in: subIds } },
        ...(me?.departmentId ? [{ subDepartmentId: null, departmentId: me.departmentId }] : []),
      ];
      return this.prisma.leaveApplication.findMany({
        where: {
          status: "pending",
          userId: { not: hodOrHrUserId },
          user: {
            OR: scope,
            ...(companyId ? { companyMap: { some: { companyId } } } : {}),
          },
        },
        include: { user: { select: { id: true, name: true, username: true } } },
        orderBy: { createdAt: "asc" },
      });
    }
    // HR — sirf apni company ke leaves; Admin/Director — sab
    const companyFilter = companyId && role === "hr"
      ? { user: { companyMap: { some: { companyId } } } }
      : {};
    return this.prisma.leaveApplication.findMany({
      where: { status: { in: ["pending", "hod_approved"] }, ...companyFilter },
      include: { user: { select: { id: true, name: true, username: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  async getBalance(userId: number, year: number) {
    return this.getOrCreateBalance(userId, year);
  }

  async listBalances(year: number, companyId?: number) {
    const users = await this.prisma.user.findMany({
      where: {
        status: "active",
        ...(companyId ? { companyMap: { some: { companyId } } } : {}),
      },
      select: { id: true, name: true, username: true, role: true, designation: true,
        department: { select: { name: true } } },
      orderBy: { name: "asc" },
    });

    const balances = await this.prisma.leaveBalance.findMany({
      where: { year, userId: { in: users.map((u) => u.id) } },
    });
    const balMap = new Map(balances.map((b) => [b.userId, b]));

    return users.map((u) => ({
      ...u,
      balance: balMap.get(u.id) ?? null,
    }));
  }

  async setBalance(actorRole: string, userId: number, year: number, dto: {
    casual?: number; sick?: number; earned?: number;
  }) {
    if (!["super_admin", "director", "hr"].includes(actorRole)) {
      throw new ForbiddenException("Not allowed");
    }
    return this.prisma.leaveBalance.upsert({
      where: { userId_year: { userId, year } },
      create: { userId, year, casual: dto.casual ?? 12, sick: dto.sick ?? 10, earned: dto.earned ?? 15 },
      update: {
        ...(dto.casual !== undefined ? { casual: dto.casual } : {}),
        ...(dto.sick !== undefined ? { sick: dto.sick } : {}),
        ...(dto.earned !== undefined ? { earned: dto.earned } : {}),
      },
    });
  }

  async listAll(role: string, deptId?: number, year?: number) {
    return this.prisma.leaveApplication.findMany({
      where: {
        ...(year ? { startDate: { gte: new Date(`${year}-01-01`), lt: new Date(`${year + 1}-01-01`) } } : {}),
        ...(deptId && !["super_admin", "director"].includes(role) ? { user: { departmentId: deptId } } : {}),
      },
      include: { user: { select: { id: true, name: true, username: true } } },
      orderBy: { createdAt: "desc" },
      take: 1000,
    });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private countDays(start: Date, end: Date): number {
    const diff = end.getTime() - start.getTime();
    return Math.floor(diff / 86_400_000) + 1;
  }

  private async getOrCreateBalance(userId: number, year: number) {
    const existing = await this.prisma.leaveBalance.findUnique({
      where: { userId_year: { userId, year } },
    });
    if (existing) return existing;
    return this.prisma.leaveBalance.create({
      data: { userId, year, casual: 12, sick: 10, earned: 15 },
    });
  }

  private async findOrFail(id: number) {
    const app = await this.prisma.leaveApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException("Leave application not found");
    return app;
  }
}
