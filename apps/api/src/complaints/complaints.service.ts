import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Role, type ComplaintCreateInput } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

type Status = "open" | "in_review" | "resolved" | "closed";

const CAN_RESOLVE: Role[] = [Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD];
const SEES_ALL: Role[] = [Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR];

@Injectable()
export class ComplaintsService {
  constructor(private prisma: PrismaService) {}

  async create(user: JwtPayload, input: ComplaintCreateInput) {
    return this.prisma.complaint.create({
      data: {
        userId: user.sub,
        isAnonymous: input.isAnonymous,
        title: input.title,
        description: input.description,
      },
    });
  }

  async list(user: JwtPayload) {
    // Director/HR/Admin see all.
    if (SEES_ALL.includes(user.role)) {
      return this.redactList(user, await this.fetchAll());
    }

    if (user.role === Role.HOD) {
      const hod = await this.prisma.user.findUnique({
        where: { id: user.sub },
        select: { departmentId: true },
      });
      const rows = await this.prisma.complaint.findMany({
        where: {
          OR: [
            { userId: user.sub },
            hod?.departmentId ? { user: { departmentId: hod.departmentId } } : {},
            { accessGrants: { some: { grantedToId: user.sub } } },
          ].filter((o) => Object.keys(o).length),
        },
        orderBy: { id: "desc" },
        take: 200,
        include: this.userInclude(),
      });
      return this.redactList(user, rows);
    }

    // Employee: own only
    const rows = await this.prisma.complaint.findMany({
      where: { userId: user.sub },
      orderBy: { id: "desc" },
      include: this.userInclude(),
    });
    return this.redactList(user, rows);
  }

  private userInclude() {
    return { user: { select: { id: true, name: true, departmentId: true } } };
  }

  private async fetchAll() {
    return this.prisma.complaint.findMany({
      orderBy: { id: "desc" },
      take: 200,
      include: this.userInclude(),
    });
  }

  /** Hide author details from everyone except the author and Admin when flagged anonymous. */
  private redactList(user: JwtPayload, rows: any[]) {
    return rows.map((r) => {
      if (r.isAnonymous && r.userId !== user.sub && user.role !== Role.SUPER_ADMIN) {
        return { ...r, user: { id: 0, name: "Anonymous", departmentId: r.user.departmentId } };
      }
      return r;
    });
  }

  async setStatus(user: JwtPayload, id: number, status: Status) {
    if (!CAN_RESOLVE.includes(user.role)) throw new ForbiddenException();
    const c = await this.prisma.complaint.findUnique({ where: { id } });
    if (!c) throw new NotFoundException();
    return this.prisma.complaint.update({
      where: { id },
      data: {
        status,
        resolvedById: status === "resolved" || status === "closed" ? user.sub : null,
        resolvedAt: status === "resolved" || status === "closed" ? new Date() : null,
      },
    });
  }

  async grantAccess(user: JwtPayload, id: number, grantedToId: number) {
    if (!SEES_ALL.includes(user.role) && user.role !== Role.HOD)
      throw new ForbiddenException();
    return this.prisma.complaintAccess.upsert({
      where: { complaintId_grantedToId: { complaintId: id, grantedToId } },
      update: {},
      create: { complaintId: id, grantedToId, grantedById: user.sub },
    });
  }

  async revokeAccess(user: JwtPayload, id: number, grantedToId: number) {
    if (!SEES_ALL.includes(user.role) && user.role !== Role.HOD)
      throw new ForbiddenException();
    await this.prisma.complaintAccess.deleteMany({
      where: { complaintId: id, grantedToId },
    });
    return { success: true };
  }
}
