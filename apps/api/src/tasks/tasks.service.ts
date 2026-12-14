import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Role, type TaskCreateInput, type TaskUpdateInput } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

const CAN_ASSIGN: Role[] = [Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD];

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService) {}

  async create(creator: JwtPayload, input: TaskCreateInput) {
    if (!CAN_ASSIGN.includes(creator.role))
      throw new ForbiddenException("Not allowed to assign tasks");
    const assignee = await this.prisma.user.findUnique({
      where: { id: input.assignedToId },
      select: { id: true, status: true },
    });
    if (!assignee || assignee.status !== "active")
      throw new BadRequestException("Assignee not found or inactive");

    return this.prisma.task.create({
      data: {
        title: input.title,
        description: input.description ?? null,
        assignedById: creator.sub,
        assignedToId: input.assignedToId,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        priority: input.priority,
        status: "pending",
      },
    });
  }

  async list(user: JwtPayload, scope: "mine" | "assigned_by_me" | "team" | "all") {
    const where: Record<string, unknown> = {};
    switch (scope) {
      case "mine":
        where.assignedToId = user.sub;
        break;
      case "assigned_by_me":
        where.assignedById = user.sub;
        break;
      case "team": {
        if (user.role !== Role.HOD && user.role !== Role.SUPER_ADMIN)
          throw new ForbiddenException();
        const hod = await this.prisma.user.findUnique({
          where: { id: user.sub },
          select: { departmentId: true },
        });
        if (hod?.departmentId) {
          where.assignedTo = { departmentId: hod.departmentId };
        } else {
          where.assignedById = user.sub;
        }
        break;
      }
      case "all":
        if (![Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR].includes(user.role))
          throw new ForbiddenException();
        break;
    }
    return this.prisma.task.findMany({
      where,
      include: {
        assignedBy: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
      },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }, { id: "desc" }],
      take: 200,
    });
  }

  async update(user: JwtPayload, id: number, input: TaskUpdateInput) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException();

    const isAssignee = task.assignedToId === user.sub;
    const isCreator = task.assignedById === user.sub;
    const isAdmin = user.role === Role.SUPER_ADMIN;

    // Assignees can only move status forward (pending → in_progress → completed).
    // Creator/admin can edit everything.
    const assigneeOnlyKeys = new Set(["status"]);
    for (const k of Object.keys(input)) {
      if (!assigneeOnlyKeys.has(k) && isAssignee && !isCreator && !isAdmin) {
        throw new ForbiddenException("Assignee can only change status");
      }
    }
    if (!isAssignee && !isCreator && !isAdmin) throw new ForbiddenException();

    const data: Record<string, unknown> = {
      title: input.title ?? undefined,
      description: input.description ?? undefined,
      priority: input.priority ?? undefined,
      status: input.status ?? undefined,
      dueDate:
        input.dueDate === undefined
          ? undefined
          : input.dueDate === null
            ? null
            : new Date(input.dueDate),
    };
    if (input.status === "completed") data.completedAt = new Date();

    return this.prisma.task.update({ where: { id }, data });
  }

  async remove(user: JwtPayload, id: number) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException();
    if (task.assignedById !== user.sub && user.role !== Role.SUPER_ADMIN)
      throw new ForbiddenException();
    await this.prisma.task.delete({ where: { id } });
    return { success: true };
  }

  async stats(userId: number) {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const [myOpen, overdue, doneThisWeek] = await this.prisma.$transaction([
      this.prisma.task.count({
        where: { assignedToId: userId, status: { in: ["pending", "in_progress"] } },
      }),
      this.prisma.task.count({
        where: {
          assignedToId: userId,
          status: { in: ["pending", "in_progress"] },
          dueDate: { lt: now },
        },
      }),
      this.prisma.task.count({
        where: {
          assignedToId: userId,
          status: "completed",
          completedAt: { gte: weekAgo },
        },
      }),
    ]);
    return { myOpen, overdue, doneThisWeek };
  }
}
