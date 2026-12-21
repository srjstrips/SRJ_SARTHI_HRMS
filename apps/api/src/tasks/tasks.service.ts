import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { TaskType, TaskStatus, TaskPriority } from "@prisma/client";

export interface CreateTaskDto {
  title: string;
  description?: string;
  taskType: TaskType;
  assignedToId: number;
  deptId?: number;
  subDeptId?: number;
  dueDate?: Date;
  priority?: TaskPriority;
  reason?: string;
  kraFeed?: boolean;
}

export interface UpdateTaskDto {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: Date;
  reason?: string;
}

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService) {}

  // ─── Create ──────────────────────────────────────────────────────────────────

  async create(creatorId: number, creatorRole: string, dto: CreateTaskDto) {
    // Role-based task type validation
    this.validateTaskTypeForRole(creatorRole, dto.taskType);

    return this.prisma.task.create({
      data: {
        title: dto.title,
        description: dto.description,
        taskType: dto.taskType,
        assignedById: creatorId,
        assignedToId: dto.assignedToId,
        deptId: dto.deptId,
        subDeptId: dto.subDeptId,
        dueDate: dto.dueDate,
        priority: dto.priority ?? "medium",
        reason: dto.reason,
        kraFeed: dto.kraFeed ?? false,
      },
      include: { assignedTo: { select: { id: true, name: true } }, subtasks: true },
    });
  }

  // ─── Update status (Kanban) ──────────────────────────────────────────────────

  async updateStatus(userId: number, userRole: string, taskId: number, status: TaskStatus) {
    const task = await this.findOrFail(taskId);
    if (!["super_admin", "hr"].includes(userRole)) this.assertCanEdit(userId, task);

    const data: any = { status };
    // Auto-stamp completedAt on first completion
    if (status === "completed" && task.status !== "completed") {
      data.completedAt = new Date();
    }
    // Clear completedAt if moved away from completed
    if (status !== "completed") {
      data.completedAt = null;
    }

    return this.prisma.task.update({ where: { id: taskId }, data });
  }

  // ─── Update task details ─────────────────────────────────────────────────────

  async update(userId: number, userRole: string, taskId: number, dto: UpdateTaskDto) {
    const task = await this.findOrFail(taskId);
    // Creator or admin/hr can edit
    if (task.assignedById !== userId && !["super_admin", "hr"].includes(userRole)) {
      throw new ForbiddenException("Only the task creator can edit it");
    }
    return this.prisma.task.update({ where: { id: taskId }, data: dto });
  }

  // ─── Subtasks ────────────────────────────────────────────────────────────────

  async addSubtask(userId: number, taskId: number, title: string) {
    const task = await this.findOrFail(taskId);
    this.assertCanEdit(userId, task);
    return this.prisma.taskSubtask.create({ data: { taskId, title } });
  }

  async updateSubtaskStatus(userId: number, subtaskId: number, status: TaskStatus) {
    const subtask = await this.prisma.taskSubtask.findUnique({ where: { id: subtaskId }, include: { task: true } });
    if (!subtask) throw new NotFoundException("Subtask not found");
    this.assertCanEdit(userId, subtask.task);
    const data: any = { status };
    if (status === "completed") data.completedAt = new Date();
    else data.completedAt = null;
    return this.prisma.taskSubtask.update({ where: { id: subtaskId }, data });
  }

  // ─── Attachments ─────────────────────────────────────────────────────────────

  async addAttachment(userId: number, taskId: number, file: {
    filePath: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
  }) {
    const task = await this.findOrFail(taskId);
    this.assertCanEdit(userId, task);
    return this.prisma.taskAttachment.create({ data: { taskId, ...file } });
  }

  // ─── List / Kanban ───────────────────────────────────────────────────────────

  async listForUser(userId: number, filters: {
    status?: TaskStatus;
    taskType?: TaskType;
    assignedToId?: number;
    scope?: "mine" | "assigned_by_me" | "team";
    role?: string;
  }) {
    // Admin/Director/HR see every task on the Team tab; the other tabs mean the same for everyone.
    const isAdmin = ["super_admin", "director", "hr"].includes(filters.role ?? "");
    const scopeWhere =
      filters.scope === "assigned_by_me"
        ? { assignedById: userId }
        : filters.scope === "team"
          ? isAdmin ? {} : { OR: [{ assignedToId: userId }, { assignedById: userId }] }
          : { assignedToId: userId }; // "mine" is the default

    return this.prisma.task.findMany({
      where: {
        ...scopeWhere,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.taskType ? { taskType: filters.taskType } : {}),
        ...(filters.assignedToId ? { assignedToId: filters.assignedToId } : {}),
      },
      include: {
        assignedTo: { select: { id: true, name: true } },
        assignedBy: { select: { id: true, name: true } },
        subtasks: true,
        attachments: true,
      },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }],
    });
  }

  async listForDept(deptId: number, filters: { status?: TaskStatus }) {
    return this.prisma.task.findMany({
      where: {
        deptId,
        ...(filters.status ? { status: filters.status } : {}),
      },
      include: {
        assignedTo: { select: { id: true, name: true } },
        subtasks: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getStats(userId: number) {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
    const [myOpen, overdue, doneThisWeek] = await Promise.all([
      this.prisma.task.count({
        where: {
          assignedToId: userId,
          status: { in: ["pending", "in_progress"] },
        },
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

  async getKanban(userId: number) {
    const tasks = await this.listForUser(userId, {});
    return {
      pending: tasks.filter((t) => t.status === "pending"),
      in_progress: tasks.filter((t) => t.status === "in_progress"),
      completed: tasks.filter((t) => t.status === "completed"),
      cancelled: tasks.filter((t) => t.status === "cancelled"),
    };
  }

  async getOne(userId: number, userRole: string, taskId: number) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        assignedTo: { select: { id: true, name: true } },
        assignedBy: { select: { id: true, name: true } },
        subtasks: true,
        attachments: true,
      },
    });
    if (!task) throw new NotFoundException("Task not found");
    if (
      task.assignedToId !== userId &&
      task.assignedById !== userId &&
      !["super_admin", "hr", "director"].includes(userRole)
    ) {
      throw new ForbiddenException();
    }
    return task;
  }

  async delete(userId: number, userRole: string, taskId: number) {
    const task = await this.findOrFail(taskId);
    if (task.assignedById !== userId && !["super_admin", "hr"].includes(userRole)) {
      throw new ForbiddenException();
    }
    return this.prisma.task.delete({ where: { id: taskId } });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async findOrFail(id: number) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException("Task not found");
    return task;
  }

  private assertCanEdit(userId: number, task: { assignedById: number; assignedToId: number }) {
    if (task.assignedById !== userId && task.assignedToId !== userId) {
      throw new ForbiddenException("Not your task");
    }
  }

  private validateTaskTypeForRole(role: string, taskType: TaskType) {
    const allowed: Record<string, TaskType[]> = {
      super_admin: ["regular", "hod", "team", "sub_dept", "director", "my_task", "checklist_task"],
      director: ["director", "hod", "team", "regular", "my_task"],
      hr: ["regular", "team", "my_task"],
      hod: ["hod", "team", "sub_dept", "regular", "my_task"],
      sub_hod: ["regular", "team", "my_task"],
      employee: ["my_task", "regular"],
    };
    const permittedTypes = allowed[role] ?? ["my_task", "regular"];
    if (!permittedTypes.includes(taskType)) {
      throw new BadRequestException(`Role '${role}' cannot create task type '${taskType}'`);
    }
  }
}
