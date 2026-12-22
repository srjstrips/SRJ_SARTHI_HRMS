import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { ProjectStatus } from "@prisma/client";

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: number, dto: {
    title: string;
    description?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    return this.prisma.project.create({
      data: {
        title: dto.title,
        description: dto.description,
        startDate: dto.startDate,
        endDate: dto.endDate,
        createdById: userId,
        members: { create: { userId, projectRole: "lead" } },
      },
      include: { members: true },
    });
  }

  async list(userId: number, userRole: string) {
    if (["super_admin", "director", "hr"].includes(userRole)) {
      return this.prisma.project.findMany({
        include: {
          members: { include: { user: { select: { id: true, name: true } } } },
          _count: { select: { updates: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    }
    // Others see only projects they are members of
    return this.prisma.project.findMany({
      where: { members: { some: { userId } } },
      include: {
        members: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { updates: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getOne(projectId: number, userId: number, userRole: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        members: { include: { user: { select: { id: true, name: true } } } },
        updates: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } },
        decisions: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } },
      },
    });
    if (!project) throw new NotFoundException("Project not found");
    this.assertCanView(project, userId, userRole);
    return project;
  }

  async update(projectId: number, userId: number, userRole: string, dto: {
    title?: string;
    description?: string;
    status?: ProjectStatus;
    startDate?: Date;
    endDate?: Date;
  }) {
    const project = await this.findOrFail(projectId);
    this.assertIsLead(project, userId, userRole);
    const data: Record<string, unknown> = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.startDate) data.startDate = new Date(dto.startDate);
    if (dto.endDate) data.endDate = new Date(dto.endDate);
    return this.prisma.project.update({ where: { id: projectId }, data });
  }

  async delete(projectId: number, userId: number, userRole: string) {
    const project = await this.findOrFail(projectId);
    this.assertIsLead(project, userId, userRole);
    return this.prisma.project.delete({ where: { id: projectId } });
  }

  async addMember(projectId: number, actorId: number, actorRole: string, targetUserId: number, role = "member") {
    const project = await this.findOrFail(projectId);
    this.assertIsLead(project, actorId, actorRole);
    return this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: targetUserId } },
      create: { projectId, userId: targetUserId, projectRole: role },
      update: { projectRole: role },
    });
  }

  async removeMember(projectId: number, actorId: number, actorRole: string, targetUserId: number) {
    const project = await this.findOrFail(projectId);
    this.assertIsLead(project, actorId, actorRole);
    return this.prisma.projectMember.delete({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });
  }

  async addUpdate(projectId: number, userId: number, content: string, progress?: number) {
    await this.findOrFail(projectId);
    return this.prisma.projectUpdate.create({
      data: { projectId, userId, content, progress },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  async addDecision(projectId: number, userId: number, decision: string) {
    await this.findOrFail(projectId);
    return this.prisma.projectDecision.create({
      data: { projectId, userId, decision },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  private async findOrFail(id: number) {
    const p = await this.prisma.project.findUnique({
      where: { id },
      include: { members: true },
    });
    if (!p) throw new NotFoundException("Project not found");
    return p;
  }

  private assertCanView(project: any, userId: number, userRole: string) {
    if (["super_admin", "director", "hr"].includes(userRole)) return;
    const isMember = project.members.some((m: any) => m.userId === userId);
    if (!isMember) throw new ForbiddenException("Not a project member");
  }

  private assertIsLead(project: any, userId: number, userRole: string) {
    if (["super_admin", "director"].includes(userRole)) return;
    const member = project.members.find((m: any) => m.userId === userId);
    if (!member || member.projectRole !== "lead") throw new ForbiddenException("Only project lead can do this");
  }
}
