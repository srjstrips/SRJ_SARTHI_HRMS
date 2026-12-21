import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  Role,
  type SelfRatingInput,
  type HodRatingInput,
  type DirectorRatingInput,
  isMonthEditable,
} from "@sarthi/shared";
import type { JwtPayload } from "../auth/token.service";

function gradeFromScore(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 75) return "Good";
  if (score >= 60) return "Average";
  return "Needs Improvement";
}

@Injectable()
export class KraService {
  constructor(private prisma: PrismaService) {}

  /** A user's own KRA points if they have any, otherwise the shared points for their role (and dept). */
  async pointsForUser(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, departmentId: true },
    });
    if (!user) throw new NotFoundException();
    const personal = await this.prisma.kraPoint.findMany({
      where: { active: true, userId },
      orderBy: [{ pointNo: "asc" }, { id: "asc" }],
    });
    if (personal.length) return personal;
    return this.prisma.kraPoint.findMany({
      where: {
        active: true,
        userId: null,
        role: user.role,
        OR: [{ departmentId: null }, { departmentId: user.departmentId }],
      },
      orderBy: { id: "asc" },
    });
  }

  async createPoint(input: {
    role: Role;
    departmentId?: number;
    pointText: string;
    weight: number;
  }) {
    return this.prisma.kraPoint.create({ data: { ...input, active: true } });
  }

  // -- Employee self-rating ------------------------------------------------

  async submitSelfRating(user: JwtPayload, input: SelfRatingInput) {
    if (!isMonthEditable(input.ratingMonth)) {
      throw new ForbiddenException("Month is locked");
    }
    return this.prisma.selfRating.upsert({
      where: {
        empUserId_kraPointId_ratingMonth: {
          empUserId: user.sub,
          kraPointId: input.kraPointId,
          ratingMonth: input.ratingMonth,
        },
      },
      update: {
        achievement: input.achievement ?? null,
        selfRating: input.selfRating,
      },
      create: {
        empUserId: user.sub,
        kraPointId: input.kraPointId,
        ratingMonth: input.ratingMonth,
        achievement: input.achievement ?? null,
        selfRating: input.selfRating,
      },
    });
  }

  async mySelfRatings(userId: number, ratingMonth: string) {
    return this.prisma.selfRating.findMany({
      where: { empUserId: userId, ratingMonth },
      include: { kraPoint: true },
    });
  }

  // -- HOD rates an employee ----------------------------------------------

  async submitHodRating(hod: JwtPayload, input: HodRatingInput) {
    if (hod.role !== Role.HOD && hod.role !== Role.SUPER_ADMIN)
      throw new ForbiddenException("HOD only");
    if (!isMonthEditable(input.ratingMonth)) {
      throw new ForbiddenException("Month is locked");
    }
    const row = await this.prisma.selfRating.findUnique({
      where: {
        empUserId_kraPointId_ratingMonth: {
          empUserId: input.empUserId,
          kraPointId: input.kraPointId,
          ratingMonth: input.ratingMonth,
        },
      },
    });
    if (!row) {
      throw new BadRequestException(
        "Employee has not submitted a self-rating for this KRA/month yet",
      );
    }
    return this.prisma.selfRating.update({
      where: { id: row.id },
      data: {
        hodRating: input.hodRating,
        hodPercentage: input.hodRating,
        hodRemark: input.hodRemark ?? null,
      },
    });
  }

  async teamPendingForHod(hodUserId: number, ratingMonth: string) {
    const hod = await this.prisma.user.findUnique({
      where: { id: hodUserId },
      select: { departmentId: true },
    });
    if (!hod?.departmentId) return [];
    return this.prisma.selfRating.findMany({
      where: {
        ratingMonth,
        hodRating: null,
        empUser: { departmentId: hod.departmentId } as any,
      } as any,
      include: {
        kraPoint: true,
        empUser: { select: { id: true, name: true } },
      },
    });
  }

  // -- Composite score aggregation ----------------------------------------

  async compositeScore(empUserId: number, ratingMonth: string) {
    const ratings = await this.prisma.selfRating.findMany({
      where: { empUserId, ratingMonth },
      include: { kraPoint: { select: { weight: true } } },
    });

    if (!ratings.length) return { empUserId, ratingMonth, selfScore: null, hodScore: null, finalScore: null, grade: null };

    let totalWeight = 0;
    let selfWeighted = 0;
    let hodWeighted = 0;
    let hodCount = 0;

    for (const r of ratings) {
      const w = Number(r.kraPoint.weight);
      totalWeight += w;
      if (r.selfRating != null) selfWeighted += Number(r.selfRating) * w;
      if (r.hodRating != null) { hodWeighted += Number(r.hodRating) * w; hodCount++; }
    }

    const selfScore = totalWeight > 0 ? +(selfWeighted / totalWeight).toFixed(2) : null;
    const hodScore = hodCount > 0 ? +(hodWeighted / totalWeight).toFixed(2) : null;

    // 30% self + 70% HOD (PHP logic match)
    const finalScore = selfScore !== null && hodScore !== null
      ? +(selfScore * 0.3 + hodScore * 0.7).toFixed(2)
      : selfScore !== null ? selfScore : null;

    const grade = finalScore === null ? null : gradeFromScore(finalScore);

    return { empUserId, ratingMonth, selfScore, hodScore, finalScore, grade, totalPoints: ratings.length };
  }

  async teamCompositeScores(hodUserId: number, ratingMonth: string) {
    const hod = await this.prisma.user.findUnique({
      where: { id: hodUserId },
      select: { departmentId: true },
    });
    if (!hod?.departmentId) return [];

    const teamMembers = await this.prisma.user.findMany({
      where: { departmentId: hod.departmentId, role: "employee", status: "active" },
      select: { id: true, name: true },
    });

    return Promise.all(
      teamMembers.map(async (m) => {
        const score = await this.compositeScore(m.id, ratingMonth);
        return { ...m, ...score };
      }),
    );
  }

  // -- HOD Self KRA (Level 3) ---------------------------------------------

  async hodSelfRatings(hodUserId: number, ratingMonth: string) {
    return this.prisma.hodKraSelfRating.findMany({
      where: { hodUserId, ratingMonth },
      include: { kraPoint: true },
    });
  }

  async submitHodSelfRating(hodUserId: number, hodRole: string, input: {
    kraPointId: number;
    ratingMonth: string;
    selfRating: number;
  }) {
    if (!["hod", "sub_hod", "super_admin"].includes(hodRole)) {
      throw new ForbiddenException("HOD only");
    }
    if (!isMonthEditable(input.ratingMonth)) {
      throw new ForbiddenException("Month is locked");
    }
    return this.prisma.hodKraSelfRating.upsert({
      where: {
        hodUserId_kraPointId_ratingMonth: {
          hodUserId,
          kraPointId: input.kraPointId,
          ratingMonth: input.ratingMonth,
        },
      },
      update: { selfRating: input.selfRating },
      create: { hodUserId, kraPointId: input.kraPointId, ratingMonth: input.ratingMonth, selfRating: input.selfRating },
    });
  }

  async hodCompositeScore(hodUserId: number, ratingMonth: string) {
    const ratings = await this.prisma.hodKraSelfRating.findMany({
      where: { hodUserId, ratingMonth },
      include: { kraPoint: { select: { weight: true } } },
    });
    if (!ratings.length) return { hodUserId, ratingMonth, selfScore: null, directorScore: null, finalScore: null, grade: null };

    let totalWeight = 0, selfWeighted = 0, dirWeighted = 0, dirCount = 0;
    for (const r of ratings) {
      const w = Number(r.kraPoint.weight);
      totalWeight += w;
      if (r.selfRating != null) selfWeighted += Number(r.selfRating) * w;
      if (r.directorRating != null) { dirWeighted += Number(r.directorRating) * w; dirCount++; }
    }

    const selfScore = totalWeight > 0 ? +(selfWeighted / totalWeight).toFixed(2) : null;
    const directorScore = dirCount > 0 ? +(dirWeighted / totalWeight).toFixed(2) : null;
    const finalScore = selfScore !== null && directorScore !== null
      ? +(selfScore * 0.3 + directorScore * 0.7).toFixed(2)
      : selfScore;
    const grade = finalScore !== null ? gradeFromScore(finalScore) : null;

    return { hodUserId, ratingMonth, selfScore, directorScore, finalScore, grade, totalPoints: ratings.length };
  }

  // Director rates HOD KRA points (Level 4)
  async submitDirectorHodRating(directorRole: string, input: {
    hodUserId: number;
    kraPointId: number;
    ratingMonth: string;
    directorRating: number;
  }) {
    if (!["director", "super_admin"].includes(directorRole)) {
      throw new ForbiddenException("Director only");
    }
    if (!isMonthEditable(input.ratingMonth)) {
      throw new ForbiddenException("Month is locked");
    }
    return this.prisma.hodKraSelfRating.upsert({
      where: {
        hodUserId_kraPointId_ratingMonth: {
          hodUserId: input.hodUserId,
          kraPointId: input.kraPointId,
          ratingMonth: input.ratingMonth,
        },
      },
      update: { directorRating: input.directorRating },
      create: {
        hodUserId: input.hodUserId,
        kraPointId: input.kraPointId,
        ratingMonth: input.ratingMonth,
        directorRating: input.directorRating,
      },
    });
  }

  // Director view: all HODs' self ratings for a month
  async allHodRatingsForDirector(ratingMonth: string) {
    const hods = await this.prisma.user.findMany({
      where: { role: "hod", status: "active" },
      select: { id: true, name: true, department: { select: { name: true } } },
    });

    return Promise.all(hods.map(async (hod) => {
      const ratings = await this.prisma.hodKraSelfRating.findMany({
        where: { hodUserId: hod.id, ratingMonth },
        include: { kraPoint: true },
      });
      const score = await this.hodCompositeScore(hod.id, ratingMonth);
      return { hod, ratings, score };
    }));
  }

  // Fixed KRA points (admin-set, not role-specific)
  async createFixedPoint(adminRole: string, input: { pointText: string; weight: number; departmentId?: number }) {
    if (!["super_admin", "director"].includes(adminRole)) throw new ForbiddenException();
    return this.prisma.kraPoint.create({
      data: { role: "employee", pointText: input.pointText, weight: input.weight, departmentId: input.departmentId, active: true },
    });
  }

  // -- Director rates an HOD ----------------------------------------------

  async submitDirectorRating(director: JwtPayload, input: DirectorRatingInput) {
    if (director.role !== Role.DIRECTOR && director.role !== Role.SUPER_ADMIN)
      throw new ForbiddenException("Director only");
    if (!isMonthEditable(input.ratingMonth)) {
      throw new ForbiddenException("Month is locked");
    }
    return this.prisma.hodOverallRating.upsert({
      where: {
        hodUserId_ratingMonth: {
          hodUserId: input.hodUserId,
          ratingMonth: input.ratingMonth,
        },
      },
      update: {
        selfPercentage: input.selfPercentage ?? undefined,
        directorPercentage: input.directorPercentage,
        remark: input.remark ?? null,
      },
      create: {
        hodUserId: input.hodUserId,
        ratingMonth: input.ratingMonth,
        selfPercentage: input.selfPercentage ?? null,
        directorPercentage: input.directorPercentage,
        remark: input.remark ?? null,
      },
    });
  }
}
