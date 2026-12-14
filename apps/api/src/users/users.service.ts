import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true, department: true, subDepartment: true },
    });
    if (!user) throw new NotFoundException();
    const { passwordHash: _ph, ...rest } = user;
    return rest;
  }

  async listPendingSignups() {
    return this.prisma.user.findMany({
      where: { status: "pending" },
      include: { profile: true, department: true },
      orderBy: { id: "desc" },
      take: 200,
    });
  }

  async approveSignup(userId: number) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { status: "active" },
    });
  }

  async rejectSignup(userId: number) {
    return this.prisma.user.delete({ where: { id: userId } });
  }
}
