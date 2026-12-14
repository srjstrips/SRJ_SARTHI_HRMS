import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Role, type LeaveApplyInput, daysBetween } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

type LeaveTypeStr = "casual" | "sick" | "earned" | "unpaid";

@Injectable()
export class LeaveService {
  constructor(private prisma: PrismaService) {}

  async myBalance(userId: number, year = new Date().getFullYear()) {
    return this.prisma.leaveBalance.upsert({
      where: { userId_year: { userId, year } },
      update: {},
      create: { userId, year },
    });
  }

  async apply(user: JwtPayload, input: LeaveApplyInput) {
    const days = daysBetween(input.startDate, input.endDate);
    const year = new Date(input.startDate).getFullYear();
    const bal = await this.myBalance(user.sub, year);
    if (input.type !== "unpaid") {
      const available = Number(bal[input.type as Exclude<LeaveTypeStr, "unpaid">]);
      if (available < days) {
        throw new BadRequestException(
          `Insufficient ${input.type} leave (available ${available}, requested ${days})`,
        );
      }
    }
    return this.prisma.leaveApplication.create({
      data: {
        userId: user.sub,
        type: input.type,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        days,
        reason: input.reason,
      },
    });
  }

  async myList(userId: number) {
    return this.prisma.leaveApplication.findMany({
      where: { userId },
      orderBy: { id: "desc" },
    });
  }

  async pendingForHod(hodUser: JwtPayload) {
    if (hodUser.role !== Role.HOD && hodUser.role !== Role.SUPER_ADMIN)
      throw new ForbiddenException();
    const hod = await this.prisma.user.findUnique({
      where: { id: hodUser.sub },
      select: { departmentId: true },
    });
    if (!hod?.departmentId && hodUser.role !== Role.SUPER_ADMIN) return [];
    return this.prisma.leaveApplication.findMany({
      where: {
        status: "pending",
        ...(hod?.departmentId
          ? { user: { departmentId: hod.departmentId } }
          : {}),
      },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { id: "desc" },
    });
  }

  async pendingForHr() {
    return this.prisma.leaveApplication.findMany({
      where: { status: "hod_approved" },
      include: { user: { select: { id: true, name: true, departmentId: true } } },
      orderBy: { id: "desc" },
    });
  }

  async hodDecide(
    hodUser: JwtPayload,
    id: number,
    decision: "approve" | "reject",
    remark?: string,
  ) {
    if (hodUser.role !== Role.HOD && hodUser.role !== Role.SUPER_ADMIN)
      throw new ForbiddenException();
    const app = await this.prisma.leaveApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException();
    if (app.status !== "pending")
      throw new BadRequestException("Not awaiting HOD decision");
    return this.prisma.leaveApplication.update({
      where: { id },
      data: {
        status: decision === "approve" ? "hod_approved" : "rejected",
        hodId: hodUser.sub,
        hodRemark: remark ?? null,
        hodDecidedAt: new Date(),
      },
    });
  }

  async hrDecide(
    hrUser: JwtPayload,
    id: number,
    decision: "approve" | "reject",
    remark?: string,
  ) {
    if (![Role.HR, Role.SUPER_ADMIN].includes(hrUser.role))
      throw new ForbiddenException();
    const app = await this.prisma.leaveApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException();
    if (app.status !== "hod_approved")
      throw new BadRequestException("Awaiting HOD first");

    if (decision === "reject") {
      return this.prisma.leaveApplication.update({
        where: { id },
        data: {
          status: "rejected",
          hrId: hrUser.sub,
          hrRemark: remark ?? null,
          hrDecidedAt: new Date(),
        },
      });
    }

    // Approve: deduct from balance in a transaction
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.leaveApplication.update({
        where: { id },
        data: {
          status: "approved",
          hrId: hrUser.sub,
          hrRemark: remark ?? null,
          hrDecidedAt: new Date(),
        },
      });
      if (app.type !== "unpaid") {
        const year = app.startDate.getFullYear();
        const key = app.type as Exclude<LeaveTypeStr, "unpaid">;
        const bal = await tx.leaveBalance.upsert({
          where: { userId_year: { userId: app.userId, year } },
          update: {},
          create: { userId: app.userId, year },
        });
        await tx.leaveBalance.update({
          where: { id: bal.id },
          data: { [key]: { decrement: app.days } },
        });
      }
      return updated;
    });
  }

  async cancel(user: JwtPayload, id: number) {
    const app = await this.prisma.leaveApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException();
    if (app.userId !== user.sub && user.role !== Role.SUPER_ADMIN)
      throw new ForbiddenException();
    if (app.status === "approved" || app.status === "rejected")
      throw new BadRequestException("Cannot cancel a decided request");
    return this.prisma.leaveApplication.update({
      where: { id },
      data: { status: "cancelled" },
    });
  }
}
