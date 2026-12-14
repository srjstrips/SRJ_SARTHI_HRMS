import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  Role,
  type NoticeCreateInput,
  type NoticeUpdateInput,
} from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

const CAN_POST: Role[] = [Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD];
const CAN_EDIT_ANY: Role[] = [Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR];

@Injectable()
export class NoticesService {
  constructor(private prisma: PrismaService) {}

  async create(author: JwtPayload, input: NoticeCreateInput) {
    if (!CAN_POST.includes(author.role))
      throw new ForbiddenException("Not allowed to post notices");
    return this.prisma.notice.create({
      data: {
        userId: author.sub,
        title: input.title,
        content: input.content,
        targetRole: input.targetRole ?? null,
        targetDeptId: input.targetDeptId ?? null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
    });
  }

  async feed(user: JwtPayload) {
    const me = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { role: true, departmentId: true },
    });
    const now = new Date();
    return this.prisma.notice.findMany({
      where: {
        AND: [
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          {
            OR: [
              { targetRole: null, targetDeptId: null },
              { targetRole: me?.role as any },
              me?.departmentId ? { targetDeptId: me.departmentId } : {},
              { userId: user.sub },
            ].filter((o) => Object.keys(o).length),
          },
        ],
      },
      orderBy: { id: "desc" },
      take: 100,
      include: { user: { select: { id: true, name: true, role: true } } },
    });
  }

  async update(user: JwtPayload, id: number, input: NoticeUpdateInput) {
    const n = await this.prisma.notice.findUnique({ where: { id } });
    if (!n) throw new NotFoundException();
    const isOwner = n.userId === user.sub;
    if (!isOwner && !CAN_EDIT_ANY.includes(user.role))
      throw new ForbiddenException();
    return this.prisma.notice.update({
      where: { id },
      data: {
        title: input.title ?? undefined,
        content: input.content ?? undefined,
        targetRole: input.targetRole ?? undefined,
        targetDeptId: input.targetDeptId ?? undefined,
        expiresAt:
          input.expiresAt === undefined
            ? undefined
            : input.expiresAt
              ? new Date(input.expiresAt)
              : null,
      },
    });
  }

  async remove(user: JwtPayload, id: number) {
    const n = await this.prisma.notice.findUnique({ where: { id } });
    if (!n) throw new NotFoundException();
    const isOwner = n.userId === user.sub;
    if (!isOwner && !CAN_EDIT_ANY.includes(user.role))
      throw new ForbiddenException();
    await this.prisma.notice.delete({ where: { id } });
    return { success: true };
  }
}
