import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { OtpService } from "../otp/otp.service";
import { PushService } from "../notifications/push.service";
import { WhatsAppService } from "../notifications/whatsapp.service";
import type { SignupInput } from "@sarthi/shared";

@Injectable()
export class SignupService {
  constructor(
    private prisma: PrismaService,
    private otp: OtpService,
    private push: PushService,
    private whatsapp: WhatsAppService,
  ) {}

  async submit(input: SignupInput) {
    await this.otp.verify(input.phone, input.otp, "signup");

    const existingUser = await this.prisma.user.findUnique({
      where: { username: input.username },
    });
    if (existingUser) throw new ConflictException("Username already taken");

    const existingPhone = await this.prisma.employeeProfile.findFirst({
      where: { contactNumber: input.phone },
    });
    if (existingPhone)
      throw new ConflictException("Phone number already registered");

    const passwordHash = await argon2.hash(input.password);

    const user = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          name: `${input.firstName} ${input.lastName}`.trim(),
          username: input.username,
          passwordHash,
          role: "employee",
          status: "pending",
          designation: input.designation,
          departmentId: input.departmentId,
          subDepartmentId: input.subDepartmentId,
          profile: {
            create: {
              firstName: input.firstName,
              lastName: input.lastName,
              gender: input.gender,
              contactNumber: input.phone,
            },
          },
          companyMap: {
            create: { companyId: input.companyId },
          },
        },
      });
      return u;
    });

    this.notifyApprovers(user.id, user.name, input.departmentId).catch(() => undefined);

    return {
      success: true,
      userId: user.id,
      message: "Signup submitted. Pending HR approval.",
    };
  }

  // ── Who can approve what ───────────────────────────────────────────────
  // Super admin approves every sign-up. Anyone else only for the departments
  // Super admin assigned to them (SignupApprover rows).

  async scope(userId: number, role: string) {
    if (role === "super_admin") {
      return { canApprove: true, all: true, departments: [] as { id: number; name: string }[] };
    }
    const rows = await this.prisma.signupApprover.findMany({
      where: { userId },
      include: { department: { select: { id: true, name: true } } },
      orderBy: { department: { name: "asc" } },
    });
    const departments = rows.map((r) => r.department);
    return { canApprove: departments.length > 0, all: false, departments };
  }

  /** Prisma filter for the pending sign-ups this person may see, or null if none. */
  async pendingWhere(userId: number, role: string) {
    const sc = await this.scope(userId, role);
    if (!sc.canApprove) return null;
    return {
      status: "pending" as const,
      ...(sc.all ? {} : { departmentId: { in: sc.departments.map((d) => d.id) } }),
    };
  }

  async listPending(userId: number, role: string) {
    const where = await this.pendingWhere(userId, role);
    if (!where) return [];
    return this.prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        createdAt: true,
        departmentId: true,
        department: { select: { id: true, name: true } },
        designation: true,
        profile: { select: { contactNumber: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  private async assertCanDecide(id: number, userId: number, role: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, status: true, departmentId: true } });
    if (!user) throw new NotFoundException("User not found");
    if (user.status !== "pending") throw new BadRequestException("This sign-up has already been handled");
    const sc = await this.scope(userId, role);
    if (sc.all) return user;
    if (!user.departmentId || !sc.departments.some((d) => d.id === user.departmentId)) {
      throw new ForbiddenException("You can only approve sign-ups for the departments assigned to you");
    }
    return user;
  }

  async approve(id: number, actorId: number, actorRole: string) {
    await this.assertCanDecide(id, actorId, actorRole);
    const user = await this.prisma.user.update({
      where: { id },
      data: { status: "active" },
      include: { profile: { select: { contactNumber: true } } },
    });
    const phone = (user.profile?.contactNumber ?? "").replace(/\D/g, "").slice(-10);
    if (phone.length === 10) {
      this.whatsapp.sendAccountActive(phone, user.name).catch(() => {});
    }
    return { success: true, message: "User approved" };
  }

  async reject(id: number, actorId: number, actorRole: string, _reason?: string) {
    await this.assertCanDecide(id, actorId, actorRole);
    await this.prisma.user.update({ where: { id }, data: { status: "inactive" } });
    return { success: true, message: "User rejected" };
  }

  // ── Super admin: manage approvers ──────────────────────────────────────

  async listApprovers() {
    const rows = await this.prisma.signupApprover.findMany({
      include: {
        user: { select: { id: true, name: true, username: true, role: true, designation: true, status: true } },
        department: { select: { id: true, name: true } },
      },
      orderBy: [{ user: { name: "asc" } }, { department: { name: "asc" } }],
    });
    const byUser = new Map<number, { user: (typeof rows)[number]["user"]; departments: { id: number; name: string }[] }>();
    for (const r of rows) {
      const e = byUser.get(r.userId) ?? { user: r.user, departments: [] };
      e.departments.push(r.department);
      byUser.set(r.userId, e);
    }
    return [...byUser.values()];
  }

  async setApprover(userId: number, departmentIds: number[]) {
    const ids = [...new Set((departmentIds ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
    if (!user) throw new NotFoundException("User not found");
    if (user.status !== "active") throw new BadRequestException("Only active employees can approve sign-ups");
    if (ids.length) {
      const found = await this.prisma.department.count({ where: { id: { in: ids } } });
      if (found !== ids.length) throw new BadRequestException("One or more departments were not found");
    }
    await this.prisma.$transaction([
      this.prisma.signupApprover.deleteMany({ where: { userId } }),
      ...(ids.length
        ? [this.prisma.signupApprover.createMany({ data: ids.map((departmentId) => ({ userId, departmentId })) })]
        : []),
    ]);
    return { ok: true, userId, departmentIds: ids };
  }

  /** New sign-up: push to Super admins and to the approvers of that department. */
  private async notifyApprovers(newUserId: number, name: string, departmentId: number) {
    const [admins, approvers] = await Promise.all([
      this.prisma.user.findMany({ where: { role: "super_admin", status: "active" }, select: { id: true } }),
      this.prisma.signupApprover.findMany({ where: { departmentId }, select: { userId: true } }),
    ]);
    const ids = [...new Set([...admins.map((a) => a.id), ...approvers.map((a) => a.userId)])];
    if (!ids.length) return;
    await this.push.sendToUsers(ids, {
      title: "New sign-up waiting for approval",
      body: `${name} has signed up and is waiting for your approval.`,
      data: { type: "signup", userId: String(newUserId) },
    });
  }
}
