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
    if (app.userId === hodUserId && actorRole !== "super_admin") throw new ForbiddenException("You cannot approve your own leave");
    const ctx = await this.approverContext(hodUserId, actorRole ?? "");
    const emp = await this.employeeScope(app.userId);
    if (!this.canLevel1(ctx, emp)) throw new ForbiddenException("You are not the first approver for this department");

    return this.prisma.leaveApplication.update({
      where: { id: applicationId },
      data: { status: action, hodId: hodUserId, hodRemark: remark, hodDecidedAt: new Date() },
    });
  }

  // ─── HR / Admin Final Decision ──────────────────────────────────────────────

  async hrDecide(hrUserId: number, applicationId: number, action: "approved" | "rejected", remark?: string, actorRole?: string, companyId?: number) {
    const app = await this.findOrFail(applicationId);
    if (app.status !== "hod_approved" && app.status !== "pending") {
      throw new BadRequestException("Application must be HOD-approved or pending before HR decision");
    }
    if (app.userId === hrUserId && actorRole !== "super_admin") throw new ForbiddenException("You cannot approve your own leave");
    const ctx = await this.approverContext(hrUserId, actorRole ?? "", companyId);
    const emp = await this.employeeScope(app.userId);
    if (!this.canLevel2(ctx, emp)) throw new ForbiddenException("You are not the final approver for this department");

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

  /**
   * Leave waiting for this person. Each item says which step they may take:
   * canLevel1 (first approval, normally the HOD) and canLevel2 (final approval, normally HR).
   */
  async listForApproval(userId: number, role: string, companyId?: number) {
    const ctx = await this.approverContext(userId, role, companyId);
    const apps = await this.prisma.leaveApplication.findMany({
      where: { status: { in: ["pending", "hod_approved"] }, ...(role === "super_admin" ? {} : { userId: { not: userId } }) },
      include: {
        user: {
          select: {
            id: true, name: true, username: true, departmentId: true, subDepartmentId: true,
            companyMap: { select: { companyId: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const out = [];
    for (const a of apps) {
      const emp = { departmentId: a.user.departmentId, subDepartmentId: a.user.subDepartmentId, companyIds: a.user.companyMap.map((c) => c.companyId) };
      const canLevel1 = a.status === "pending" && this.canLevel1(ctx, emp);
      const canLevel2 = this.canLevel2(ctx, emp);
      if (!canLevel1 && !canLevel2) continue;
      // HOD-only approvers see just the first step, as before.
      if (a.status === "hod_approved" && !canLevel2) continue;
      if (a.status === "pending" && !canLevel1 && !this.isFallbackFinal(ctx)) continue;
      const { companyMap: _c, departmentId: _d, subDepartmentId: _s, ...user } = a.user;
      out.push({ ...a, user, canLevel1, canLevel2 });
    }
    return out;
  }

  // ─── Leave approvers (who approves which department, per level) ────────────

  /** Everything needed to decide what one person may approve. */
  private async approverContext(userId: number, role: string, companyId?: number) {
    const [rows, subs, me, mine] = await Promise.all([
      this.prisma.leaveApprover.findMany({ select: { userId: true, departmentId: true, level: true } }),
      this.prisma.hodSubDepartment.findMany({ where: { hodUserId: userId }, select: { subDepartmentId: true } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { departmentId: true } }),
      this.prisma.companyUserMap.findMany({ where: { userId }, select: { companyId: true } }),
    ]);
    const configured = { 1: new Set<number>(), 2: new Set<number>() } as Record<1 | 2, Set<number>>;
    const assigned = { 1: new Set<number>(), 2: new Set<number>() } as Record<1 | 2, Set<number>>;
    for (const r of rows) {
      const lvl = (r.level === 2 ? 2 : 1) as 1 | 2;
      configured[lvl].add(r.departmentId);
      if (r.userId === userId) assigned[lvl].add(r.departmentId);
    }
    const companies = new Set<number>(mine.map((c) => c.companyId));
    if (companyId) companies.add(companyId);
    return {
      userId, role, configured, assigned, companies,
      subDeptIds: new Set(subs.map((s) => s.subDepartmentId)),
      departmentId: me?.departmentId ?? null,
    };
  }

  private async employeeScope(userId: number) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, subDepartmentId: true, companyMap: { select: { companyId: true } } },
    });
    return { departmentId: u?.departmentId ?? null, subDepartmentId: u?.subDepartmentId ?? null, companyIds: (u?.companyMap ?? []).map((c) => c.companyId) };
  }

  /** First approval: the department's level-1 approvers if any are set, else the HOD rule. */
  private canLevel1(ctx: Awaited<ReturnType<LeaveService["approverContext"]>>, emp: { departmentId: number | null; subDepartmentId: number | null }) {
    if (ctx.role === "super_admin") return true;
    if (emp.departmentId && ctx.configured[1].has(emp.departmentId)) return ctx.assigned[1].has(emp.departmentId);
    if (ctx.role !== "hod" && ctx.role !== "sub_hod") return false;
    if (emp.subDepartmentId) return ctx.subDeptIds.has(emp.subDepartmentId);
    return !!ctx.departmentId && ctx.departmentId === emp.departmentId;
  }

  /** Final approval: the department's level-2 approvers if any are set, else HR of the same company or a director. */
  private canLevel2(ctx: Awaited<ReturnType<LeaveService["approverContext"]>>, emp: { departmentId: number | null; companyIds: number[] }) {
    if (ctx.role === "super_admin") return true;
    if (emp.departmentId && ctx.configured[2].has(emp.departmentId)) return ctx.assigned[2].has(emp.departmentId);
    if (ctx.role === "director") return true;
    if (ctx.role === "hr") return emp.companyIds.length === 0 || emp.companyIds.some((c) => ctx.companies.has(c));
    return false;
  }

  /** Default final approvers (HR/director/admin) also see requests still waiting for the first step. */
  private isFallbackFinal(ctx: { role: string }) {
    return ["hr", "director", "super_admin"].includes(ctx.role);
  }

  async listApprovers() {
    const rows = await this.prisma.leaveApprover.findMany({
      include: {
        user: { select: { id: true, name: true, username: true, role: true, designation: true, status: true } },
        department: { select: { id: true, name: true } },
      },
      orderBy: [{ user: { name: "asc" } }, { department: { name: "asc" } }],
    });
    type Row = (typeof rows)[number];
    const byUser = new Map<number, { user: Row["user"]; level1: { id: number; name: string }[]; level2: { id: number; name: string }[] }>();
    for (const r of rows) {
      const e = byUser.get(r.userId) ?? { user: r.user, level1: [], level2: [] };
      (r.level === 2 ? e.level2 : e.level1).push(r.department);
      byUser.set(r.userId, e);
    }
    return [...byUser.values()];
  }

  /** Replace a person's departments for both levels. Both empty removes them. */
  async setApprover(userId: number, level1: number[], level2: number[]) {
    const clean = (xs: number[]) => [...new Set((xs ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    const l1 = clean(level1);
    const l2 = clean(level2);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
    if (!user) throw new NotFoundException("User not found");
    if ((l1.length || l2.length) && user.status !== "active") throw new BadRequestException("Only active employees can approve leave");
    const all = [...new Set([...l1, ...l2])];
    if (all.length) {
      const found = await this.prisma.department.count({ where: { id: { in: all } } });
      if (found !== all.length) throw new BadRequestException("One or more departments were not found");
    }
    const data = [
      ...l1.map((departmentId) => ({ userId, departmentId, level: 1 })),
      ...l2.map((departmentId) => ({ userId, departmentId, level: 2 })),
    ];
    await this.prisma.$transaction([
      this.prisma.leaveApprover.deleteMany({ where: { userId } }),
      ...(data.length ? [this.prisma.leaveApprover.createMany({ data })] : []),
    ]);
    return { ok: true, userId, level1: l1, level2: l2 };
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
    const defaults = await this.quotaForUser(userId);
    return this.prisma.leaveBalance.upsert({
      where: { userId_year: { userId, year } },
      create: {
        userId,
        year,
        casual: dto.casual ?? defaults.casual,
        sick: dto.sick ?? defaults.sick,
        earned: dto.earned ?? defaults.earned,
      },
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

    const defaults = await this.quotaForUser(userId);
    return this.prisma.leaveBalance.create({
      data: { userId, year, ...defaults },
    });
  }

  // ─── Quota rules (HR-configured, per department + designation) ───────────────

  /** Matching LeaveQuotaRule for this user's department+designation, or the 12/10/15 fallback. */
  private async quotaForUser(userId: number): Promise<{ casual: number; sick: number; earned: number }> {
    const FALLBACK = { casual: 12, sick: 10, earned: 15 };
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, designation: true },
    });
    if (!user?.departmentId || !user.designation) return FALLBACK;

    const rule = await this.prisma.leaveQuotaRule.findFirst({
      where: {
        departmentId: user.departmentId,
        designation: { equals: user.designation, mode: "insensitive" },
      },
    });
    if (!rule) return FALLBACK;
    return { casual: Number(rule.casual), sick: Number(rule.sick), earned: Number(rule.earned) };
  }

  async listQuotaRules(deptId?: number) {
    return this.prisma.leaveQuotaRule.findMany({
      where: deptId ? { departmentId: deptId } : undefined,
      include: { department: { select: { name: true } } },
      orderBy: [{ departmentId: "asc" }, { designation: "asc" }],
    });
  }

  async setQuotaRule(actorRole: string, dto: {
    departmentId: number; designation: string; casual?: number; sick?: number; earned?: number;
  }) {
    if (!["super_admin", "director", "hr"].includes(actorRole)) {
      throw new ForbiddenException("Not allowed");
    }
    const designation = dto.designation.trim();
    if (!designation) throw new BadRequestException("Designation is required");

    return this.prisma.leaveQuotaRule.upsert({
      where: { departmentId_designation: { departmentId: dto.departmentId, designation } },
      create: {
        departmentId: dto.departmentId,
        designation,
        casual: dto.casual ?? 12,
        sick: dto.sick ?? 10,
        earned: dto.earned ?? 15,
      },
      update: {
        ...(dto.casual !== undefined ? { casual: dto.casual } : {}),
        ...(dto.sick !== undefined ? { sick: dto.sick } : {}),
        ...(dto.earned !== undefined ? { earned: dto.earned } : {}),
      },
    });
  }

  async deleteQuotaRule(actorRole: string, id: number) {
    if (!["super_admin", "director", "hr"].includes(actorRole)) {
      throw new ForbiddenException("Not allowed");
    }
    await this.prisma.leaveQuotaRule.delete({ where: { id } }).catch(() => undefined);
    return { success: true };
  }

  private async findOrFail(id: number) {
    const app = await this.prisma.leaveApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException("Leave application not found");
    return app;
  }
}
