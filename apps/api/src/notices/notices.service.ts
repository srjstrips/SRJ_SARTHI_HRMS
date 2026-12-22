import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { Role } from "@prisma/client";

@Injectable()
export class NoticesService {
  constructor(private prisma: PrismaService) {}

  async create(userId: number, dto: {
    title: string;
    content: string;
    targetRole?: Role;
    targetDeptId?: number;
    targetSubDeptId?: number;
    expiresAt?: Date;
  }) {
    return this.prisma.notice.create({
      data: {
        userId,
        title: dto.title,
        content: dto.content,
        targetRole: dto.targetRole,
        targetDeptId: dto.targetDeptId,
        targetSubDeptId: dto.targetSubDeptId,
        expiresAt: dto.expiresAt,
      },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  async list(viewerId: number, viewerRole: string, viewerDeptId?: number, viewerSubDeptId?: number) {
    const now = new Date();
    // JWT does not carry department info, so read it from the user record.
    if (viewerDeptId === undefined || viewerSubDeptId === undefined) {
      const me = await this.prisma.user.findUnique({
        where: { id: viewerId },
        select: { departmentId: true, subDepartmentId: true },
      });
      viewerDeptId = viewerDeptId ?? me?.departmentId ?? undefined;
      viewerSubDeptId = viewerSubDeptId ?? me?.subDepartmentId ?? undefined;
    }
    return this.prisma.notice.findMany({
      where: {
        AND: [
          {
            OR: [
              { targetRole: null, targetDeptId: null, targetSubDeptId: null },
              { targetRole: viewerRole as Role },
              { targetDeptId: viewerDeptId ?? -1 },
              { targetSubDeptId: viewerSubDeptId ?? -1 },
              { userId: viewerId },
            ],
          },
          {
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
        ],
      },
      include: {
        user: { select: { id: true, name: true } },
        _count: { select: { comments: true, likes: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getOne(id: number) {
    const notice = await this.prisma.notice.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true } },
        comments: {
          include: { user: { select: { id: true, name: true } } },
          orderBy: { createdAt: "asc" },
        },
        likes: true,
        attachments: true,
      },
    });
    if (!notice) throw new NotFoundException("Notice not found");
    return notice;
  }

  async addComment(noticeId: number, userId: number, content: string) {
    await this.ensureExists(noticeId);
    return this.prisma.noticeComment.create({
      data: { noticeId, userId, content },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  async deleteComment(commentId: number, userId: number, userRole: string) {
    const comment = await this.prisma.noticeComment.findUnique({ where: { id: commentId } });
    if (!comment) throw new NotFoundException();
    if (comment.userId !== userId && !["super_admin", "hr"].includes(userRole)) {
      throw new ForbiddenException();
    }
    return this.prisma.noticeComment.delete({ where: { id: commentId } });
  }

  async toggleLike(noticeId: number, userId: number) {
    await this.ensureExists(noticeId);
    const existing = await this.prisma.noticeLike.findUnique({
      where: { noticeId_userId: { noticeId, userId } },
    });
    if (existing) {
      await this.prisma.noticeLike.delete({ where: { noticeId_userId: { noticeId, userId } } });
      return { liked: false };
    }
    await this.prisma.noticeLike.create({ data: { noticeId, userId } });
    return { liked: true };
  }

  async addAttachment(noticeId: number, userId: number, userRole: string, file: {
    filePath: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
  }) {
    const notice = await this.ensureExists(noticeId);
    if (notice.userId !== userId && !["super_admin", "hr", "director"].includes(userRole)) {
      throw new ForbiddenException();
    }
    return this.prisma.noticeAttachment.create({ data: { noticeId, ...file } });
  }

  async delete(noticeId: number, userId: number, userRole: string) {
    const notice = await this.ensureExists(noticeId);
    if (notice.userId !== userId && !["super_admin", "hr"].includes(userRole)) {
      throw new ForbiddenException();
    }
    return this.prisma.notice.delete({ where: { id: noticeId } });
  }

  private async ensureExists(noticeId: number) {
    const notice = await this.prisma.notice.findUnique({ where: { id: noticeId } });
    if (!notice) throw new NotFoundException("Notice not found");
    return notice;
  }
}
