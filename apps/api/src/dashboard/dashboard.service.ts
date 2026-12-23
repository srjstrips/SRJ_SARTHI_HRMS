import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async get(userId: number, role: string, deptId?: number) {
    const [dashData, birthdays, signups] = await Promise.all([
      this.getRoleData(userId, role, deptId),
      this.upcomingBirthdays(),
      this.signupsFor(userId, role),
    ]);
    // Sign-up numbers depend on who may approve them, not on the role.
    return { ...dashData, ...signups, birthdays };
  }

  /** Pending sign-ups this person may approve: Super admin all, others only their assigned departments. */
  private async signupsFor(userId: number, role: string) {
    let where: { status: "pending"; departmentId?: { in: number[] } } | null = { status: "pending" };
    if (role !== "super_admin") {
      const rows = await this.prisma.signupApprover.findMany({ where: { userId }, select: { departmentId: true } });
      where = rows.length ? { status: "pending", departmentId: { in: rows.map((r) => r.departmentId) } } : null;
    }
    if (!where) return { canApproveSignups: false, pendingSignups: 0, pendingSignupList: [] };
    const [pendingSignups, pendingSignupList] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { id: "desc" },
        take: 5,
        select: { id: true, name: true, username: true, designation: true, createdAt: true, department: { select: { name: true } } },
      }),
    ]);
    return { canApproveSignups: true, pendingSignups, pendingSignupList };
  }

  private async getRoleData(userId: number, role: string, deptId?: number) {
    switch (role) {
      case "super_admin":
      case "hr":
        return this.adminDashboard();
      case "director":
        return this.directorDashboard();
      case "hod":
      case "sub_hod":
        return this.hodDashboard(userId, deptId);
      default:
        return this.employeeDashboard(userId);
    }
  }

  private async upcomingBirthdays() {
    const today = new Date();
    const upcoming: { name: string; dob: string; daysLeft: number }[] = [];
    // Check next 7 days
    const profiles = await this.prisma.employeeProfile.findMany({
      where: { dob: { not: null } },
      select: { dob: true, user: { select: { name: true, status: true } } },
    });
    for (const p of profiles) {
      if (!p.dob || p.user.status !== "active") continue;
      const dob = new Date(p.dob);
      const thisYear = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
      if (thisYear < today) thisYear.setFullYear(today.getFullYear() + 1);
      const daysLeft = Math.ceil((thisYear.getTime() - today.getTime()) / 86400000);
      if (daysLeft <= 7) {
        upcoming.push({ name: p.user.name, dob: p.dob!.toISOString().slice(0, 10), daysLeft });
      }
    }
    return upcoming.sort((a, b) => a.daysLeft - b.daysLeft);
  }

  private async adminDashboard() {
    const [
      totalEmployees,
      pendingSignups,
      openLeaves,
      openComplaints,
      taskStats,
      kaizenThisMonth,
      pendingSignupList,
    ] = await Promise.all([
      this.prisma.user.count({ where: { status: "active" } }),
      this.prisma.user.count({ where: { status: "pending" } }),
      this.prisma.leaveApplication.count({ where: { status: { in: ["pending", "hod_approved"] } } }),
      this.prisma.complaint.count({ where: { status: { in: ["open", "in_review"] } } }),
      this.prisma.task.groupBy({ by: ["status"], _count: { id: true } }),
      this.prisma.kaizenSubmission.count({
        where: { createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } },
      }),
      this.prisma.user.findMany({
        where: { status: "pending" },
        orderBy: { id: "desc" },
        take: 5,
        select: { id: true, name: true, username: true, designation: true, createdAt: true, department: { select: { name: true } } },
      }),
    ]);

    return {
      totalEmployees,
      pendingSignups,
      openLeaves,
      openComplaints,
      tasks: Object.fromEntries(taskStats.map((s) => [s.status, s._count.id])),
      kaizenThisMonth,
      pendingSignupList,
    };
  }

  private async directorDashboard() {
    const [employees, hodCount, taskStats, kpiOverview, projectStats] = await Promise.all([
      this.prisma.user.count({ where: { status: "active" } }),
      this.prisma.user.count({ where: { role: "hod", status: "active" } }),
      this.prisma.task.groupBy({ by: ["status"], _count: { id: true } }),
      this.prisma.selfRating.groupBy({
        by: ["ratingMonth"],
        _avg: { selfRating: true, hodRating: true },
        orderBy: { ratingMonth: "desc" },
        take: 6,
      }),
      this.prisma.project.groupBy({ by: ["status"], _count: { id: true } }),
    ]);

    return {
      employees,
      hodCount,
      tasks: Object.fromEntries(taskStats.map((s) => [s.status, s._count.id])),
      kpiTrend: kpiOverview,
      projects: Object.fromEntries(projectStats.map((s) => [s.status, s._count.id])),
    };
  }

  private async hodDashboard(hodUserId: number, deptId?: number) {
    const hod = await this.prisma.user.findUnique({ where: { id: hodUserId }, select: { departmentId: true } });
    const subs = await this.prisma.hodSubDepartment.findMany({
      where: { hodUserId },
      select: { subDepartmentId: true },
    });
    const subIds = subs.map((s) => s.subDepartmentId);

    const [teamSize, pendingLeaves, teamTasks, pendingKaizens, sopsPending, pendingSignups] = await Promise.all([
      this.prisma.user.count({ where: { subDepartmentId: { in: subIds }, status: "active" } }),
      this.prisma.leaveApplication.count({
        where: { status: "pending", user: { subDepartmentId: { in: subIds } } },
      }),
      this.prisma.task.groupBy({
        by: ["status"],
        where: {
          OR: [
            { assignedToId: hodUserId },
            ...(hod?.departmentId ? [{ deptId: hod.departmentId }] : []),
          ],
        },
        _count: { id: true },
      }),
      this.prisma.kaizenSubmission.count({
        where: { status: "submitted", owner: { subDepartmentId: { in: subIds } } },
      }),
      this.prisma.sopSubmission.count({
        where: { hodId: hodUserId, hodApproval: "submitted" },
      }),
      hod?.departmentId
        ? this.prisma.user.count({ where: { status: "pending", departmentId: hod.departmentId } })
        : Promise.resolve(0),
    ]);

    return {
      teamSize,
      pendingLeaves,
      tasks: Object.fromEntries(teamTasks.map((s) => [s.status, s._count.id])),
      pendingKaizens,
      sopsPending,
      pendingSignups,
    };
  }

  private async employeeDashboard(userId: number) {
    const thisYear = new Date().getFullYear();
    const thisMonth = `${thisYear}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;

    const [myTasks, leaveBalance, myLeaves, myKaizens, latestRating] = await Promise.all([
      this.prisma.task.groupBy({
        by: ["status"],
        where: { assignedToId: userId },
        _count: { id: true },
      }),
      this.prisma.leaveBalance.findUnique({ where: { userId_year: { userId, year: thisYear } } }),
      this.prisma.leaveApplication.count({
        where: { userId, status: { in: ["pending", "hod_approved"] } },
      }),
      this.prisma.kaizenSubmission.count({ where: { ownerId: userId } }),
      this.prisma.selfRating.findMany({
        where: { empUserId: userId, ratingMonth: thisMonth },
        select: { selfRating: true, hodRating: true, kraPoint: { select: { pointText: true } } },
      }),
    ]);

    return {
      tasks: Object.fromEntries(myTasks.map((s) => [s.status, s._count.id])),
      leaveBalance,
      pendingLeaves: myLeaves,
      kaizenCount: myKaizens,
      currentMonthRatings: latestRating,
    };
  }
}

