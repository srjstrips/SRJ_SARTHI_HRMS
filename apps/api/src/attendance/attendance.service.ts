import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AttendanceService {
  constructor(private prisma: PrismaService) {}

  private today() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  async checkIn(userId: number, note?: string) {
    const date = this.today();
    const existing = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId, date } },
    });
    if (existing?.checkIn) throw new BadRequestException("Already checked in today");
    const now = new Date();
    return this.prisma.attendance.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, checkIn: now, status: "present", note },
      update: { checkIn: now, note },
    });
  }

  async checkOut(userId: number) {
    const date = this.today();
    const existing = await this.prisma.attendance.findUnique({
      where: { userId_date: { userId, date } },
    });
    if (!existing?.checkIn) throw new BadRequestException("Not checked in today");
    if (existing.checkOut) throw new BadRequestException("Already checked out today");
    return this.prisma.attendance.update({
      where: { userId_date: { userId, date } },
      data: { checkOut: new Date() },
    });
  }

  async todayStatus(userId: number) {
    const date = this.today();
    return this.prisma.attendance.findUnique({
      where: { userId_date: { userId, date } },
    });
  }

  async myHistory(userId: number, month?: string) {
    const where: any = { userId };
    if (month) {
      const [y, m] = month.split("-").map(Number);
      where.date = {
        gte: new Date(y, m - 1, 1),
        lt: new Date(y, m, 1),
      };
    }
    return this.prisma.attendance.findMany({
      where,
      orderBy: { date: "desc" },
      take: 60,
    });
  }

  // HOD/HR/Admin: team attendance for a date
  async teamAttendance(deptId: number | undefined, date?: string) {
    const targetDate = date ? new Date(date) : this.today();
    targetDate.setHours(0, 0, 0, 0);

    const users = await this.prisma.user.findMany({
      where: {
        status: "active",
        ...(deptId ? { departmentId: deptId } : {}),
      },
      select: { id: true, name: true, designation: true, department: { select: { name: true } } },
    });

    const records = await this.prisma.attendance.findMany({
      where: { date: targetDate, userId: { in: users.map((u) => u.id) } },
    });
    const recMap = new Map(records.map((r) => [r.userId, r]));

    return users.map((u) => ({
      ...u,
      attendance: recMap.get(u.id) ?? null,
    }));
  }

  // Admin: mark attendance manually for an employee
  async markManual(actorRole: string, userId: number, date: string, status: string, note?: string) {
    if (!["super_admin", "hr", "hod"].includes(actorRole)) throw new BadRequestException("Not allowed");
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return this.prisma.attendance.upsert({
      where: { userId_date: { userId, date: d } },
      create: { userId, date: d, status, note },
      update: { status, note },
    });
  }
}
