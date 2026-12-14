import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Resolve the HOD user id that should review a submitter's SOP.
 * Rules (spec §2):
 *   1. If submitter has sub-department → use HOD mapped to that sub-dept.
 *   2. If none assigned AND department has exactly ONE HOD → use that HOD.
 *   3. If multiple HODs and none assigned → return null (unassigned, any dept HOD may pick up).
 *   4. If submitter is the HOD themselves → fallback to another HOD; never self.
 */
@Injectable()
export class SopHodResolver {
  constructor(private prisma: PrismaService) {}

  async resolveForSubmitter(submitterUserId: number): Promise<number | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: submitterUserId },
      select: { id: true, role: true, departmentId: true, subDepartmentId: true },
    });
    if (!user) return null;

    // Sub-department HOD mapping
    if (user.subDepartmentId) {
      const maps = await this.prisma.hodSubDepartment.findMany({
        where: { subDepartmentId: user.subDepartmentId },
        select: { hodUserId: true },
      });
      const candidates = maps.map((m) => m.hodUserId).filter((id) => id !== user.id);
      if (candidates.length === 1) return candidates[0];
      if (candidates.length > 1) return candidates[0]; // pick first; UI shows unassigned-pool
    }

    // Department fallback: exactly one HOD
    if (user.departmentId) {
      const deptHods = await this.prisma.user.findMany({
        where: {
          role: "hod",
          departmentId: user.departmentId,
          status: "active",
          NOT: { id: user.id },
        },
        select: { id: true },
      });
      if (deptHods.length === 1) return deptHods[0].id;
    }

    return null;
  }
}
