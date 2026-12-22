import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  Role,
  type ChecklistTemplateCreateInput,
  periodKey,
} from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

const CAN_MANAGE: Role[] = [Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD];

@Injectable()
export class ChecklistService {
  constructor(private prisma: PrismaService) {}

  async createTemplate(user: JwtPayload, input: ChecklistTemplateCreateInput) {
    if (!CAN_MANAGE.includes(user.role)) throw new ForbiddenException();
    return this.prisma.checklistTemplate.create({
      data: {
        title: input.title,
        frequency: input.frequency,
        targetRole: input.targetRole ?? null,
        targetDeptId: input.targetDeptId ?? null,
        createdById: user.sub,
        items: {
          create: input.items.map((text, i) => ({ position: i, text })),
        },
      },
      include: { items: { orderBy: { position: "asc" } } },
    });
  }

  async templatesForUser(user: JwtPayload) {
    const me = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { role: true, departmentId: true },
    });
    return this.prisma.checklistTemplate.findMany({
      where: {
        active: true,
        OR: [
          { targetRole: null, targetDeptId: null },
          { targetRole: me?.role as any },
          me?.departmentId ? { targetDeptId: me.departmentId } : {},
        ].filter((o) => Object.keys(o).length),
      },
      include: { items: { orderBy: { position: "asc" } } },
      orderBy: { id: "desc" },
    });
  }

  async myRun(user: JwtPayload, templateId: number) {
    const template = await this.prisma.checklistTemplate.findUnique({
      where: { id: templateId },
      include: { items: { orderBy: { position: "asc" } } },
    });
    if (!template) throw new NotFoundException();
    const key = periodKey(template.frequency as any);

    let run = await this.prisma.checklistRun.findUnique({
      where: {
        templateId_userId_periodKey: {
          templateId,
          userId: user.sub,
          periodKey: key,
        },
      },
      include: { completions: true },
    });
    if (!run) {
      run = await this.prisma.checklistRun.create({
        data: {
          templateId,
          userId: user.sub,
          periodKey: key,
          totalCount: template.items.length,
        },
        include: { completions: true },
      });
    }
    return { template, run };
  }

  async tick(
    user: JwtPayload,
    templateId: number,
    itemId: number,
    checked: boolean,
    note?: string,
  ) {
    const { template, run } = await this.myRun(user, templateId);
    const itemExists = template.items.some((i) => i.id === itemId);
    if (!itemExists) throw new NotFoundException("Item not in template");

    if (checked) {
      await this.prisma.checklistItemCompletion.upsert({
        where: { runId_itemId: { runId: run.id, itemId } },
        update: { checked: true, note: note ?? null, completedAt: new Date() },
        create: { runId: run.id, itemId, checked: true, note: note ?? null },
      });
    } else {
      await this.prisma.checklistItemCompletion.deleteMany({
        where: { runId: run.id, itemId },
      });
    }

    const completedCount = await this.prisma.checklistItemCompletion.count({
      where: { runId: run.id, checked: true },
    });
    return this.prisma.checklistRun.update({
      where: { id: run.id },
      data: { completedCount },
      include: { completions: true },
    });
  }

  async teamProgress(user: JwtPayload, templateId: number) {
    if (!CAN_MANAGE.includes(user.role)) throw new ForbiddenException();
    const template = await this.prisma.checklistTemplate.findUnique({
      where: { id: templateId },
    });
    if (!template) throw new NotFoundException();
    const key = periodKey(template.frequency as any);
    const runs = await this.prisma.checklistRun.findMany({
      where: { templateId, periodKey: key },
      orderBy: { completedCount: "desc" },
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: runs.map((r) => r.userId) } },
      select: { id: true, name: true },
    });
    const names = new Map(users.map((u) => [u.id, u.name]));
    return runs.map((r) => ({ ...r, user: { id: r.userId, name: names.get(r.userId) ?? `#${r.userId}` } }));
  }

  async archiveTemplate(user: JwtPayload, id: number) {
    if (!CAN_MANAGE.includes(user.role)) throw new ForbiddenException();
    return this.prisma.checklistTemplate.update({
      where: { id },
      data: { active: false },
    });
  }
}
