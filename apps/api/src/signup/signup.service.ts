import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { OtpService } from "../otp/otp.service";
import type { SignupInput } from "@sarthi/shared";

@Injectable()
export class SignupService {
  constructor(
    private prisma: PrismaService,
    private otp: OtpService,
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

    return {
      success: true,
      userId: user.id,
      message: "Signup submitted. Pending HR approval.",
    };
  }

  async listPending(actorRole: string, actorId: number) {
    // HR sees only their own department's pending signups
    // super_admin sees all
    let deptFilter: { departmentId: number } | {} = {};
    if (actorRole === "hr") {
      const actor = await this.prisma.user.findUnique({ where: { id: actorId }, select: { departmentId: true } });
      if (actor?.departmentId) deptFilter = { departmentId: actor.departmentId };
    }
    return this.prisma.user.findMany({
      where: { status: "pending", ...deptFilter },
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

  async approve(id: number, approvedById: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException("User not found");

    await this.prisma.user.update({
      where: { id },
      data: { status: "active" },
    });

    return { success: true, message: "User approved" };
  }

  async reject(id: number, approvedById: number, reason?: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException("User not found");

    await this.prisma.user.update({
      where: { id },
      data: { status: "inactive" },
    });

    return { success: true, message: "User rejected" };
  }
}
