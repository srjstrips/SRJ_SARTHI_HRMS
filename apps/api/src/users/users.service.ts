import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { WhatsAppService } from "../notifications/whatsapp.service";
import type { Role, UserStatus } from "@prisma/client";

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private whatsapp: WhatsAppService,
  ) {}

  async create(actorRole: string, dto: {
    name: string; username: string; password: string;
    email?: string; role?: string; contactNumber?: string;
    departmentId?: number; designationId?: number;
  }) {
    if (!["super_admin", "hr"].includes(actorRole)) throw new ForbiddenException();
    const hash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        username: dto.username,
        passwordHash: hash,
        email: dto.email ?? null,
        role: (dto.role as any) ?? "employee",
        status: "active",
        departmentId: dto.departmentId ?? null,
        profile: {
          create: {
            firstName: dto.name.split(" ")[0],
            lastName: dto.name.split(" ").slice(1).join(" ") || "-",
            contactNumber: dto.contactNumber ?? "",
          },
        },
      },
    });
    const { passwordHash: _ph, ...rest } = user;

    const phone = (dto.contactNumber ?? "").replace(/\D/g, "").slice(-10);
    if (phone.length === 10) {
      this.whatsapp.sendAccountActive(phone, user.name).catch(() => {});
    }

    return rest;
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true, department: true, subDepartment: true },
    });
    if (!user) throw new NotFoundException();
    const { passwordHash: _ph, ...rest } = user;
    // Super admin approves all sign-ups; others only if assigned departments.
    const canApproveSignups =
      user.role === "super_admin" || (await this.prisma.signupApprover.count({ where: { userId } })) > 0;
    return { ...rest, canApproveSignups };
  }

  /** "My team": everyone active in my own department, with a few safe fields only. Open to every role. */
  async team(userId: number) {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, department: { select: { id: true, name: true } } },
    });
    if (!me?.departmentId) return { department: null, total: 0, hods: 0, employees: 0, members: [] };
    const rows = await this.prisma.user.findMany({
      where: { departmentId: me.departmentId, status: "active" },
      select: {
        id: true, name: true, designation: true, role: true, status: true, profilePicture: true,
        subDepartment: { select: { name: true } },
        companyMap: { select: { company: { select: { name: true } } }, take: 1 },
      },
      orderBy: { name: "asc" },
    });
    const isLead = (r: string) => r === "hod" || r === "sub_hod";
    const members = rows
      .map((u) => ({ id: u.id, name: u.name, designation: u.designation, role: u.role, status: u.status, company: u.companyMap[0]?.company?.name ?? null, subDepartment: u.subDepartment?.name ?? null, isMe: u.id === userId }))
      .sort((a, b) => Number(isLead(b.role)) - Number(isLead(a.role)) || a.name.localeCompare(b.name));
    const hods = members.filter((m) => isLead(m.role)).length;
    return { department: me.department, total: members.length, hods, employees: members.length - hods, members };
  }

  async list(
    filters: { status?: UserStatus; role?: Role; deptId?: number; search?: string },
    actorRole?: string,
    actorId?: number,
    actorCompanyId?: number,
  ) {
    // HOD: sees everyone in their own department (e.g. IT HOD -> all IT staff) plus any
    // sub-departments they are mapped to.
    let hodScope: object | undefined;
    if (actorRole === "hod" && actorId) {
      const [me, subs] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: actorId }, select: { departmentId: true } }),
        this.prisma.hodSubDepartment.findMany({ where: { hodUserId: actorId }, select: { subDepartmentId: true } }),
      ]);
      const or: object[] = [{ id: actorId }];
      if (me?.departmentId) or.push({ departmentId: me.departmentId });
      if (subs.length) or.push({ subDepartmentId: { in: subs.map((s) => s.subDepartmentId) } });
      hodScope = { OR: or };
    }

    const items = await this.prisma.user.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.role ? { role: filters.role } : {}),
        ...(filters.deptId ? { departmentId: filters.deptId } : {}),
        ...(hodScope ? { AND: [hodScope] } : {}),
        // HR sees only their company's employees
        ...(actorRole === "hr" && actorCompanyId
          ? { companyMap: { some: { companyId: actorCompanyId } } }
          : {}),
        ...(filters.search
          ? {
              OR: [
                { name: { contains: filters.search, mode: "insensitive" } },
                { username: { contains: filters.search, mode: "insensitive" } },
                { profile: { employeeId: { contains: filters.search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        status: true,
        designation: true,
        departmentId: true,
        subDepartmentId: true,
        profilePicture: true,
        lastLoginAt: true,
        createdAt: true,
        profile: { select: { employeeId: true, contactNumber: true, doj: true } },
        department: { select: { name: true } },
        subDepartment: { select: { name: true } },
        companyMap: { select: { company: { select: { id: true, name: true } } }, take: 1 },
        hodOfSubDepartments: { select: { subDepartment: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  async getOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        profile: true,
        department: true,
        subDepartment: true,
        hodOfSubDepartments: { include: { subDepartment: true } },
        companyMap: { include: { company: true }, take: 1 },
      },
    });
    if (!user) throw new NotFoundException("User not found");
    const { passwordHash: _ph, ...rest } = user;
    return rest;
  }

  async update(actorId: number, actorRole: string, targetId: number, dto: {
    name?: string;
    email?: string;
    role?: Role;
    status?: UserStatus;
    designation?: string;
    departmentId?: number;
    subDepartmentId?: number;
    profilePicture?: string;
  }) {
    const isSelf = actorId === targetId;
    const isAdmin = ["super_admin", "hr"].includes(actorRole);
    if (!isSelf && !isAdmin) throw new ForbiddenException();

    const before = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!before) throw new NotFoundException();

    // Whitelist fields: self-service may only touch cosmetic fields, never role/status/department.
    const selfFields = ["name", "email", "profilePicture"] as const;
    const adminFields = [...selfFields, "role", "status", "designation", "departmentId", "subDepartmentId"] as const;
    const data: Record<string, unknown> = {};
    for (const key of isAdmin ? adminFields : selfFields) {
      if (dto[key] !== undefined) data[key] = dto[key];
    }

    const updated = await this.prisma.user.update({ where: { id: targetId }, data });

    const fields = Object.keys(data) as Array<keyof typeof dto>;
    for (const field of fields) {
      const oldVal = String((before as any)[field] ?? "");
      const newVal = String(data[field] ?? "");
      if (oldVal !== newVal) {
        await this.prisma.employeeChangeLog.create({
          data: { userId: targetId, changedById: actorId, field, oldValue: oldVal, newValue: newVal },
        });
      }
    }

    const { passwordHash: _ph, ...rest } = updated;
    return rest;
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException();
    const ok = await argon2.verify(user.passwordHash, currentPassword);
    if (!ok) throw new ForbiddenException("Current password is incorrect");
    const hash = await argon2.hash(newPassword);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: hash } });
    return { success: true };
  }

  async resetPassword(actorRole: string, targetId: number, newPassword: string) {
    if (!["super_admin", "hr"].includes(actorRole)) throw new ForbiddenException();
    const hash = await argon2.hash(newPassword);
    await this.prisma.user.update({ where: { id: targetId }, data: { passwordHash: hash } });
    return { success: true };
  }

  async getChangeHistory(userId: number) {
    return this.prisma.employeeChangeLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async bulkImport(actorRole: string, rows: Array<Record<string, any>>) {
    if (!["super_admin", "hr"].includes(actorRole)) throw new ForbiddenException();

    const results = { created: 0, failed: [] as string[] };
    for (const row of rows) {
      try {
        const username = String(row["Username"] ?? row.username ?? "").trim();
        const name = String(row["Name"] ?? row.name ?? "").trim();
        const phone = String(row["Phone"] ?? row.phone ?? "").trim();
        if (!username || !name || !phone) {
          results.failed.push(`Row missing required fields: ${JSON.stringify(row)}`);
          continue;
        }
        const hash = await argon2.hash(phone);
        await this.prisma.user.create({
          data: {
            username,
            name,
            passwordHash: hash,
            email: row["Email"] ?? row.email ?? null,
            designation: row["Designation"] ?? row.designation ?? null,
            role: "employee",
            status: "active",
            profile: {
              create: {
                firstName: name.split(" ")[0],
                lastName: name.split(" ").slice(1).join(" ") || "-",
                contactNumber: phone,
                employeeId: row["Employee ID"] ?? row.employeeId ?? null,
                doj: row["DOJ"] ? new Date(row["DOJ"]) : null,
              },
            },
          },
        });
        results.created++;
      } catch (e: any) {
        results.failed.push(e?.message ?? "Unknown error");
      }
    }
    return results;
  }

  async listPendingSignups() {
    return this.prisma.user.findMany({
      where: { status: "pending" },
      include: { profile: true, department: true },
      orderBy: { id: "desc" },
      take: 200,
    });
  }

  async approveSignup(userId: number) {
    return this.prisma.user.update({ where: { id: userId }, data: { status: "active" } });
  }

  async rejectSignup(userId: number) {
    return this.prisma.user.delete({ where: { id: userId } });
  }

  async deactivate(actorRole: string, targetId: number) {
    if (!["super_admin", "hr"].includes(actorRole)) throw new ForbiddenException();
    return this.prisma.user.update({ where: { id: targetId }, data: { status: "inactive" } });
  }

  async deleteEmployee(actorRole: string, actorId: number, targetId: number, actorCompanyId?: number) {
    // Only HR, Director, super_admin can delete (HOD can no longer hard-delete)
    if (!["super_admin", "director", "hr"].includes(actorRole)) {
      throw new ForbiddenException("Not allowed to delete employees");
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true, companyMap: { select: { companyId: true } } },
    });
    if (!target) throw new NotFoundException("Employee not found");

    // Cannot delete admin/director/hr roles (only super_admin can)
    const protectedRoles = ["super_admin", "director", "hr"];
    if (protectedRoles.includes(target.role) && actorRole !== "super_admin") {
      throw new ForbiddenException("Cannot delete this role");
    }

    // Cannot delete yourself
    if (target.id === actorId) throw new ForbiddenException("Cannot delete yourself");

    // HOD/HR company scope check
    if (actorCompanyId && actorRole !== "super_admin" && actorRole !== "director") {
      const targetCompanyId = target.companyMap[0]?.companyId;
      if (targetCompanyId && targetCompanyId !== actorCompanyId) {
        throw new ForbiddenException("Cannot delete employee from another company");
      }
    }

    // Hard delete: erase everything the user owns, unlink them from other
    // people's records, then delete the user (remaining relations cascade).
    // Team members are never touched.
    return this.prisma.$transaction(async (tx) => {
      const id = targetId;

      // Other people's records where this user was only an approver: keep them, clear the link.
      await tx.sopSubmission.updateMany({ where: { hodId: id }, data: { hodId: null } });
      await tx.sopSubmission.updateMany({ where: { directorId: id }, data: { directorId: null } });
      await tx.kaizenSubmission.updateMany({ where: { hodId: id }, data: { hodId: null } });
      await tx.kaizenSubmission.updateMany({ where: { directorId: id }, data: { directorId: null } });
      await tx.auditLog.updateMany({ where: { userId: id }, data: { userId: null } });

      // Records the user owns (children such as subtasks/attachments cascade).
      await tx.task.deleteMany({ where: { OR: [{ assignedById: id }, { assignedToId: id }] } });
      await tx.sopSubmission.deleteMany({ where: { ownerId: id } });
      await tx.kaizenSubmission.deleteMany({ where: { ownerId: id } });
      await tx.selfRating.deleteMany({ where: { empUserId: id } });

      const ownKra = await tx.kraPoint.findMany({ where: { userId: id }, select: { id: true } });
      const kraIds = ownKra.map((k) => k.id);
      if (kraIds.length) {
        await tx.selfRating.deleteMany({ where: { kraPointId: { in: kraIds } } });
        await tx.hodKraSelfRating.deleteMany({ where: { kraPointId: { in: kraIds } } });
        await tx.kraPoint.deleteMany({ where: { id: { in: kraIds } } });
      }

      await tx.notice.deleteMany({ where: { userId: id } });
      await tx.complaint.deleteMany({ where: { userId: id } });

      // If the user was an HOD, hand each sub-department left without an HOD
      // to a Super admin (the acting one if they are super admin, else the first active one).
      const hodMaps = await tx.hodSubDepartment.findMany({ where: { hodUserId: id }, select: { subDepartmentId: true } });
      if (hodMaps.length) {
        const fallback = actorRole === "super_admin" && actorId !== id
          ? { id: actorId }
          : await tx.user.findFirst({
              where: { role: "super_admin", status: "active", id: { not: id } },
              orderBy: { id: "asc" },
              select: { id: true },
            });
        for (const { subDepartmentId } of hodMaps) {
          const otherHod = await tx.hodSubDepartment.findFirst({
            where: { subDepartmentId, hodUserId: { not: id } },
            select: { id: true },
          });
          if (!otherHod && fallback) {
            await tx.hodSubDepartment.create({ data: { subDepartmentId, hodUserId: fallback.id } });
          }
        }
      }

      // Profile, attendance, leaves, chat, projects, tokens, HOD mapping cascade from here.
      const deleted = await tx.user.delete({ where: { id }, select: { id: true, name: true } });
      return { ok: true, deleted };
    }, { timeout: 30000 });
  }
}
