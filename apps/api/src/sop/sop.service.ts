import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SopHodResolver } from "./sop.hod-resolver";
import type { SopCreateInput } from "@sarthi/shared";
import { SopStatus } from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";
import { Role } from "@sarthi/shared";

type SopStatusValue = (typeof SopStatus)[keyof typeof SopStatus];

const OWNER_EDITABLE: SopStatusValue[] = [
  SopStatus.DRAFT,
  SopStatus.SUBMITTED,
  SopStatus.HOD_REJECTED,
  SopStatus.DIRECTOR_REJECTED,
];

const DIRECTOR_VISIBLE: SopStatusValue[] = [
  SopStatus.REVIEWED,
  SopStatus.APPROVED,
  SopStatus.DIRECTOR_REJECTED,
];

@Injectable()
export class SopService {
  constructor(
    private prisma: PrismaService,
    private hodResolver: SopHodResolver,
  ) {}

  private toDate(v?: string | null): Date | null {
    return v ? new Date(v) : null;
  }

  async create(ownerId: number, input: SopCreateInput, submit: boolean) {
    const owner = await this.prisma.user.findUnique({
      where: { id: ownerId },
      select: { role: true },
    });
    if (!owner) throw new NotFoundException("Owner not found");

    let hodId: number | null = null;
    let status: SopStatusValue = SopStatus.DRAFT;
    let submittedAt: Date | null = null;
    let reviewedByHodAt: Date | null = null;

    if (submit) {
      submittedAt = new Date();
      if (owner.role === Role.HOD) {
        // HOD authoring → skip HOD approval, straight to Director
        status = SopStatus.REVIEWED;
        reviewedByHodAt = new Date();
      } else {
        status = SopStatus.SUBMITTED;
        hodId = await this.hodResolver.resolveForSubmitter(ownerId);
      }
    }

    return this.prisma.sopSubmission.create({
      data: {
        ownerId,
        title: input.title,
        sopDepartment: input.sopDepartment,
        sopNo: input.sopNo,
        issueNo: input.issueNo ?? null,
        revisionNo: input.revisionNo ?? null,
        issueDate: this.toDate(input.issueDate),
        reviewDate: this.toDate(input.reviewDate),
        effectiveDate: this.toDate(input.effectiveDate),
        purposeObjective: input.purposeObjective,
        scopeText: input.scopeText,
        definitionsJson: (input.definitions as any) ?? undefined,
        raciJson: (input.raci as any) ?? undefined,
        procedureJson: (input.procedure as any) ?? undefined,
        flowchartText: input.flowchartText ?? null,
        referenceStandard: input.referenceStandard ?? null,
        hodId,
        hodApproval: status,
        reviewedByHodAt,
        submittedAt,
      },
    });
  }

  /** Attach an imported file (PDF/DOCX/XLSX). Title = file name. */
  async importFile(
    ownerId: number,
    params: { title: string; department: string; sopNo: string; pdfKey: string },
  ) {
    const owner = await this.prisma.user.findUnique({
      where: { id: ownerId },
      select: { role: true },
    });
    const status: SopStatusValue =
      owner?.role === Role.HOD ? SopStatus.REVIEWED : SopStatus.SUBMITTED;
    const hodId =
      owner?.role === Role.HOD
        ? null
        : await this.hodResolver.resolveForSubmitter(ownerId);
    return this.prisma.sopSubmission.create({
      data: {
        ownerId,
        title: params.title,
        sopDepartment: params.department,
        sopNo: params.sopNo,
        pdfPath: params.pdfKey,
        hodId,
        hodApproval: status,
        submittedAt: new Date(),
        reviewedByHodAt: owner?.role === Role.HOD ? new Date() : null,
      },
    });
  }

  private async hodOwnsDepartment(hodId: number, ownerId: number): Promise<boolean> {
    const [hod, owner] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: hodId }, select: { departmentId: true } }),
      this.prisma.user.findUnique({ where: { id: ownerId }, select: { departmentId: true } }),
    ]);
    return !!hod?.departmentId && hod.departmentId === owner?.departmentId;
  }

  async update(user: JwtPayload, sopId: number, input: Partial<SopCreateInput>) {
    const sop = await this.prisma.sopSubmission.findUnique({ where: { id: sopId } });
    if (!sop) throw new NotFoundException();

    const isOwner = sop.ownerId === user.sub;
    const isAdmin = user.role === Role.SUPER_ADMIN;
    const isHod = user.role === Role.HOD;
    const isDirector = user.role === Role.DIRECTOR;
    const status = sop.hodApproval as SopStatusValue;

    let allowed = false;
    if (isAdmin) allowed = true;
    else if (isOwner && OWNER_EDITABLE.includes(status)) allowed = true;
    else if (isHod) allowed = await this.hodOwnsDepartment(user.sub, sop.ownerId);
    else if (isDirector && DIRECTOR_VISIBLE.includes(status)) allowed = true;

    if (!allowed) throw new ForbiddenException("Cannot edit SOP in this state");

    // Owner edit of a rejected SOP → re-enter approval chain.
    let nextStatus: SopStatusValue = status;
    if (isOwner && status === SopStatus.HOD_REJECTED) nextStatus = SopStatus.SUBMITTED;
    else if (isOwner && status === SopStatus.DIRECTOR_REJECTED) {
      nextStatus =
        user.role === Role.HOD ? SopStatus.REVIEWED : SopStatus.SUBMITTED;
    }

    return this.prisma.sopSubmission.update({
      where: { id: sopId },
      data: {
        title: input.title ?? undefined,
        sopDepartment: input.sopDepartment ?? undefined,
        sopNo: input.sopNo ?? undefined,
        issueNo: input.issueNo ?? undefined,
        revisionNo: input.revisionNo ?? undefined,
        issueDate: input.issueDate ? new Date(input.issueDate) : undefined,
        reviewDate: input.reviewDate ? new Date(input.reviewDate) : undefined,
        effectiveDate: input.effectiveDate
          ? new Date(input.effectiveDate)
          : undefined,
        purposeObjective: input.purposeObjective ?? undefined,
        scopeText: input.scopeText ?? undefined,
        definitionsJson: input.definitions ?? undefined,
        raciJson: input.raci ?? undefined,
        procedureJson: input.procedure ?? undefined,
        flowchartText: input.flowchartText ?? undefined,
        referenceStandard: input.referenceStandard ?? undefined,
        hodApproval: nextStatus,
      },
    });
  }

  async hodDecision(
    hodUser: JwtPayload,
    sopId: number,
    decision: "approve" | "reject",
    remark?: string,
    signatureJson?: Record<string, unknown>,
  ) {
    if (hodUser.role !== Role.HOD && hodUser.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException();
    }
    const sop = await this.prisma.sopSubmission.findUnique({ where: { id: sopId } });
    if (!sop) throw new NotFoundException();
    if (sop.hodApproval !== SopStatus.SUBMITTED) {
      throw new BadRequestException("SOP not awaiting HOD review");
    }
    if (
      hodUser.role === Role.HOD &&
      (sop.ownerId === hodUser.sub || !(await this.hodOwnsDepartment(hodUser.sub, sop.ownerId)))
    ) {
      throw new ForbiddenException("Not your department");
    }
    return this.prisma.sopSubmission.update({
      where: { id: sopId },
      data:
        decision === "approve"
          ? {
              hodApproval: SopStatus.REVIEWED,
              hodId: hodUser.sub,
              reviewedByHodAt: new Date(),
              hodApprovedAt: new Date(),
              reviewedJson: (signatureJson as any) ?? undefined,
            }
          : {
              hodApproval: SopStatus.HOD_REJECTED,
              hodId: hodUser.sub,
              hodRemark: remark ?? null,
            },
    });
  }

  async directorDecision(
    dirUser: JwtPayload,
    sopId: number,
    decision: "approve" | "reject",
    remark?: string,
    signatureJson?: Record<string, unknown>,
  ) {
    if (dirUser.role !== Role.DIRECTOR && dirUser.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException();
    }
    const sop = await this.prisma.sopSubmission.findUnique({ where: { id: sopId } });
    if (!sop) throw new NotFoundException();
    if (sop.hodApproval !== SopStatus.REVIEWED) {
      throw new BadRequestException("SOP not ready for Director review");
    }
    return this.prisma.sopSubmission.update({
      where: { id: sopId },
      data:
        decision === "approve"
          ? {
              hodApproval: SopStatus.APPROVED,
              directorId: dirUser.sub,
              directorApprovedAt: new Date(),
              approvedJson: (signatureJson as any) ?? undefined,
            }
          : {
              hodApproval: SopStatus.DIRECTOR_REJECTED,
              directorId: dirUser.sub,
              directorRemark: remark ?? null,
            },
    });
  }

  async list(user: JwtPayload, filter?: { status?: SopStatusValue }) {
    const where: Record<string, unknown> = {};
    if (filter?.status) where.hodApproval = filter.status;

    switch (user.role) {
      case Role.EMPLOYEE:
        where.ownerId = user.sub;
        break;
      case Role.HOD: {
        const hod = await this.prisma.user.findUnique({
          where: { id: user.sub },
          select: { departmentId: true },
        });
        where.OR = [
          { hodId: user.sub },
          { ownerId: user.sub },
          hod?.departmentId
            ? { owner: { departmentId: hod.departmentId } }
            : {},
        ].filter((o) => Object.keys(o).length);
        break;
      }
      case Role.DIRECTOR:
        where.hodApproval = {
          in: filter?.status ? [filter.status] : DIRECTOR_VISIBLE,
        };
        break;
      case Role.HR:
      case Role.SUPER_ADMIN:
        // see all
        break;
    }

    return this.prisma.sopSubmission.findMany({
      where,
      orderBy: { id: "desc" },
      take: 200,
      include: {
        owner: { select: { id: true, name: true, username: true } },
        hod: { select: { id: true, name: true } },
        director: { select: { id: true, name: true } },
      },
    });
  }

  async get(user: JwtPayload, sopId: number) {
    const sop = await this.prisma.sopSubmission.findUnique({
      where: { id: sopId },
      include: {
        owner: { select: { id: true, name: true, username: true } },
        hod: { select: { id: true, name: true } },
        director: { select: { id: true, name: true } },
      },
    });
    if (!sop) throw new NotFoundException();

    const canSee =
      user.role === Role.SUPER_ADMIN ||
      user.role === Role.HR ||
      sop.ownerId === user.sub ||
      (user.role === Role.HOD &&
        (sop.hodId === user.sub || (await this.hodOwnsDepartment(user.sub, sop.ownerId)))) ||
      (user.role === Role.DIRECTOR &&
        DIRECTOR_VISIBLE.includes(sop.hodApproval as SopStatusValue));

    if (!canSee) throw new ForbiddenException();
    return sop;
  }

  async remove(user: JwtPayload, sopId: number) {
    const sop = await this.prisma.sopSubmission.findUnique({ where: { id: sopId } });
    if (!sop) throw new NotFoundException();
    const isOwnerDraft =
      sop.ownerId === user.sub && sop.hodApproval === SopStatus.DRAFT;
    if (!isOwnerDraft && user.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException("Only owner (drafts) or admin can delete");
    }
    await this.prisma.sopSubmission.delete({ where: { id: sopId } });
    return { success: true };
  }
}
