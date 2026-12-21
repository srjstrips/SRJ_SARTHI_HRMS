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
  taskType?: TaskType;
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

/** Who may hand out tasks. Employees cannot. */
const ASSIGN_ANYONE = ["super_admin", "director", "hr"];
const ASSIGN_DEPT = ["hod", "sub_hod"];
/** Task type stamped on a task, based on who created it. */
const TYPE_FOR_ROLE: Record<string, TaskType> = {
  director: "director", hod: "hod", sub_hod: "team", super_admin: "regular", hr: "regular",
};

export type HodAssignScope = "own_department" | "any_department";
const HOD_SCOPE_KEY = "tasks.hodAssignScope";

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService) {}

  // ─── Assignment rules ────────────────────────────────────────────────────────

  async getSettings(): Promise<{ hodAssignScope: HodAssignScope }> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: HOD_SCOPE_KEY } });
    return { hodAssignScope: row?.value === "any_department" ? "any_department" : "own_department" };
  }

  async setSettings(body: { hodAssignScope?: string }) {
    if (body.hodAssignScope !== "own_department" && body.hodAssignScope !== "any_department") {
      throw new BadRequestException("hodAssignScope must be own_department or any_department");
    }
    await this.prisma.appSetting.upsert({
      where: { key: HOD_SCOPE_KEY },
      create: { key: HOD_SCOPE_KEY, value: body.hodAssignScope },
      update: { value: body.hodAssignScope },
    });
    return this.getSettings();
  }

  /** Filter for the people this user may assign tasks to; null = may not assign at all. */
  private async assigneeFilter(userId: number, role: string) {
    if (ASSIGN_ANYONE.includes(role)) return { status: "active" as const };
    if (!ASSIGN_DEPT.includes(role)) return null;
    const { hodAssignScope } = await this.getSettings();
    if (hodAssignScope === "any_department") return { status: "active" as const };
    const me = await this.prisma.user.findUnique({ where: { id: userId }, select: { departmentId: true } });
    // No department on file: they can only give tasks to themselves.
    return me?.departmentId
      ? { status: "active" as const, departmentId: me.departmentId }
      : { status: "active" as const, id: userId };
  }

  async listAssignees(userId: number, role: string) {
    const where = await this.assigneeFilter(userId, role);
    if (!where) return [];
    return this.prisma.user.findMany({
      where,
      select: { id: true, name: true, designation: true, department: { select: { name: true } } },
      orderBy: { name: "asc" },
    });
  }

  // ─── Create ──────────────────────────────────────────────────────────────────

  async create(creatorId: number, creatorRole: string, dto: CreateTaskDto) {
    const where = await this.assigneeFilter(creatorId, creatorRole);
    if (!where) throw new ForbiddenException("Employees cannot assign tasks");
    if (!dto.title?.trim()) throw new BadRequestException("Title is required");
    const assignedToId = Number(dto.assignedToId);
    const allowed = await this.prisma.user.findFirst({ where: { ...where, id: assignedToId }, select: { id: true } });
    if (!allowed) {
      throw new ForbiddenException(
        ASSIGN_DEPT.includes(creatorRole)
          ? "You can only assign tasks to people in your department"
          : "That person is not an active employee",
      );
    }

    const taskType = dto.taskType ?? TYPE_FOR_ROLE[creatorRole] ?? "regular";
    this.validateTaskTypeForRole(creatorRole, taskType);

    return this.prisma.task.create({
      data: {
        title: dto.title.trim(),
        description: dto.description,
        taskType,
        assignedById: creatorId,
        assignedToId,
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
    };
    const permittedTypes = allowed[role] ?? [];
    if (!permittedTypes.includes(taskType)) {
      throw new BadRequestException(`Role '${role}' cannot create task type '${taskType}'`);
    }
  }
}
