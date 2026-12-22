import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { KaizenCreateInput } from "@sarthi/shared";
import { Role } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

const EDIT_GRACE_HOURS = 24;

interface AttachmentInput {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
}

interface ExternalContributorInput {
  name: string;
  role?: string;
  email?: string;
}

@Injectable()
export class KaizenService {
  constructor(private prisma: PrismaService) {}

  // Auto-generate KZN-{YEAR}-{00001} style reference ID
  private async generateRefId(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `KZN-${year}-`;
    const count = await this.prisma.kaizenSubmission.count({
      where: { refId: { startsWith: prefix } },
    });
    return `${prefix}${String(count + 1).padStart(5, "0")}`;
  }

  async create(
    ownerId: number,
    input: KaizenCreateInput,
    attachments: AttachmentInput[] = [],
    externals: ExternalContributorInput[] = [],
  ) {
    const refId = await this.generateRefId();
    return this.prisma.kaizenSubmission.create({
      data: {
        refId,
        ownerId,
        categoriesJson: input.categories,
        categoryOther: input.categoryOther ?? null,
        benefitsJson: input.benefits,
        benefitOther: input.benefitOther ?? null,
        ideaTitle: input.ideaTitle,
        descriptionOfIdea: input.descriptionOfIdea,
        benefitsDetails: input.benefitsDetails,
        supportingDataNote: input.supportingDataNote ?? null,
        implementationSuggestions: input.implementationSuggestions,
        additionalComments: input.additionalComments ?? null,
        signatureName: input.signatureName,
        submittedDate: new Date(input.submittedDate),
        contactNumber: input.contactNumber,
        isOriginal: input.isOriginal,
        teamVisibility: input.teamVisibility,
        attachments: {
          create: attachments.map((a) => ({
            filePath: a.key,
            fileName: a.fileName,
            fileSize: a.size,
            mimeType: a.contentType,
          })),
        },
        externalContributors: {
          create: externals.map((e) => ({
            name: e.name,
            role: e.role ?? null,
            email: e.email ?? null,
          })),
        },
      },
      include: { attachments: true, externalContributors: true },
    });
  }

  async list(user: JwtPayload) {
    switch (user.role) {
      case Role.SUPER_ADMIN:
      case Role.DIRECTOR:
        return this.prisma.kaizenSubmission.findMany({
          orderBy: { id: "desc" },
          take: 200,
          include: { owner: { select: { id: true, name: true } } },
        });
      case Role.HR:
        return this.prisma.kaizenSubmission.findMany({
          orderBy: { id: "desc" },
          take: 200,
          include: { owner: { select: { id: true, name: true } } },
        });
      case Role.HOD: {
        const hod = await this.prisma.user.findUnique({
          where: { id: user.sub },
          select: { departmentId: true },
        });
        return this.prisma.kaizenSubmission.findMany({
          where: hod?.departmentId
            ? {
                OR: [
                  { ownerId: user.sub },
                  { owner: { departmentId: hod.departmentId } },
                ],
              }
            : { ownerId: user.sub },
          orderBy: { id: "desc" },
          take: 200,
          include: { owner: { select: { id: true, name: true } } },
        });
      }
      case Role.EMPLOYEE:
      default:
        return this.prisma.kaizenSubmission.findMany({
          where: {
            OR: [
              { ownerId: user.sub },
              { teamVisibility: "public" },
              {
                teamVisibility: "team",
                owner: {
                  departmentId: (
                    await this.prisma.user.findUnique({
                      where: { id: user.sub },
                      select: { departmentId: true },
                    })
                  )?.departmentId,
                },
              },
            ],
          },
          orderBy: { id: "desc" },
          take: 200,
          include: { owner: { select: { id: true, name: true } } },
        });
    }
  }

  async get(user: JwtPayload, id: number) {
    const k = await this.prisma.kaizenSubmission.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, departmentId: true } },
        hod: { select: { id: true, name: true } },
        director: { select: { id: true, name: true } },
        attachments: true,
        externalContributors: true,
      },
    });
    if (!k) throw new NotFoundException();

    const canSee =
      user.role === Role.SUPER_ADMIN ||
      user.role === Role.DIRECTOR ||
      user.role === Role.HR ||
      k.ownerId === user.sub ||
      k.teamVisibility === "public" ||
      (k.teamVisibility === "team" &&
        (await this.sameDept(user.sub, k.owner.departmentId)));

    if (!canSee) throw new ForbiddenException();
    return k;
  }

  private async sameDept(userId: number, ownerDept: number | null): Promise<boolean> {
    if (!ownerDept) return false;
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true },
    });
    return u?.departmentId === ownerDept;
  }

  async setVisibility(
    user: JwtPayload,
    id: number,
    visibility: "private" | "team" | "public",
  ) {
    const k = await this.prisma.kaizenSubmission.findUnique({ where: { id } });
    if (!k) throw new NotFoundException();
    const isOwner = k.ownerId === user.sub;
    const isAdminish = ([Role.SUPER_ADMIN, Role.DIRECTOR, Role.HOD] as string[]).includes(user.role);
    if (!isOwner && !isAdminish) throw new ForbiddenException();
    return this.prisma.kaizenSubmission.update({
      where: { id },
      data: { teamVisibility: visibility },
    });
  }

  async update(user: JwtPayload, id: number, input: Partial<KaizenCreateInput>) {
    const k = await this.prisma.kaizenSubmission.findUnique({ where: { id } });
    if (!k) throw new NotFoundException();

    const ageHours = (Date.now() - k.createdAt.getTime()) / 3_600_000;
    const isOwner = k.ownerId === user.sub;
    const isAdmin = user.role === Role.SUPER_ADMIN;
    const isHod = user.role === Role.HOD;

    if (isOwner && ageHours > EDIT_GRACE_HOURS && !isAdmin && !isHod) {
      throw new ForbiddenException("Edit window expired (24h)");
    }
    if (!isOwner && !isAdmin && !isHod) throw new ForbiddenException();

    return this.prisma.kaizenSubmission.update({
      where: { id },
      data: {
        categoriesJson: input.categories ?? undefined,
        categoryOther: input.categoryOther ?? undefined,
        benefitsJson: input.benefits ?? undefined,
        benefitOther: input.benefitOther ?? undefined,
        ideaTitle: input.ideaTitle ?? undefined,
        descriptionOfIdea: input.descriptionOfIdea ?? undefined,
        benefitsDetails: input.benefitsDetails ?? undefined,
        supportingDataNote: input.supportingDataNote ?? undefined,
        implementationSuggestions: input.implementationSuggestions ?? undefined,
        additionalComments: input.additionalComments ?? undefined,
      },
    });
  }

  async hodDecide(user: JwtPayload, id: number, action: "hod_approved" | "hod_rejected", remark?: string) {
    const hodUserId = user.sub;
    if (user.role !== Role.HOD && user.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException("HOD only");
    }
    const k = await this.prisma.kaizenSubmission.findUnique({
      where: { id },
      include: { owner: { select: { departmentId: true } } },
    });
    if (!k) throw new NotFoundException();
    if (k.ownerId === hodUserId && user.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException("Cannot decide your own kaizen");
    }
    if (user.role === Role.HOD && !(await this.sameDept(hodUserId, k.owner.departmentId))) {
      throw new ForbiddenException("Not your department");
    }
    if (k.status !== "submitted") throw new BadRequestException("Already decided");
    return this.prisma.kaizenSubmission.update({
      where: { id },
      data: { status: action, hodId: hodUserId, hodRemark: remark ?? null, hodDecidedAt: new Date() },
    });
  }

  async directorDecide(user: JwtPayload, id: number, approved: boolean, remark?: string) {
    if (user.role !== Role.DIRECTOR && user.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException("Director only");
    }
    const k = await this.prisma.kaizenSubmission.findUnique({ where: { id } });
    if (!k) throw new NotFoundException();
    if (k.status !== "hod_approved") throw new BadRequestException("Must be hod_approved first");
    return this.prisma.kaizenSubmission.update({
      where: { id },
      data: {
        status: approved ? "director_approved" : "director_rejected",
        directorId: user.sub,
        directorRemark: remark ?? null,
        directorDecidedAt: new Date(),
      },
    });
  }

  async remove(user: JwtPayload, id: number) {
    if (user.role !== Role.SUPER_ADMIN) throw new ForbiddenException("Admin only");
    await this.prisma.kaizenSubmission.delete({ where: { id } });
    return { success: true };
  }

  async teamCandidates(user: JwtPayload) {
    const u = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { departmentId: true, subDepartmentId: true },
    });
    if (!u) throw new BadRequestException();
    return this.prisma.user.findMany({
      where: {
        status: "active",
        NOT: { id: user.sub },
        OR: [
          u.subDepartmentId ? { subDepartmentId: u.subDepartmentId } : {},
          u.departmentId ? { departmentId: u.departmentId } : {},
        ].filter((o) => Object.keys(o).length),
      },
      select: { id: true, name: true, designation: true },
      orderBy: { name: "asc" },
      take: 50,
    });
  }
}
