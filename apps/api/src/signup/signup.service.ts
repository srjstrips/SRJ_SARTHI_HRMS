import { ConflictException, Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { OtpService } from "../otp/otp.service";
import type { SignupInput } from "@sarthi/shared";

@Injectable()
export class SignupService {
  constructor(
    private prisma: PrismaService,
    private otp: OtpService,
  ) {}

  async submit(input: SignupInput) {
    await this.otp.verify(input.phone, input.otp, "signup");

    const existingUser = await this.prisma.user.findUnique({
      where: { username: input.username },
    });
    if (existingUser) throw new ConflictException("Username already taken");

    const existingPhone = await this.prisma.employeeProfile.findUnique({
      where: { contactNumber: input.phone },
    });
    if (existingPhone)
      throw new ConflictException("Phone number already registered");

    const passwordHash = await argon2.hash(input.password);

    const user = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          name: `${input.firstName} ${input.lastName}`.trim(),
          username: input.username,
          passwordHash,
          role: "employee",
          status: "pending",
          designation: input.designation,
          departmentId: input.departmentId,
          subDepartmentId: input.subDepartmentId,
          profile: {
            create: {
              firstName: input.firstName,
              lastName: input.lastName,
              gender: input.gender,
              contactNumber: input.phone,
            },
          },
          companyMap: {
            create: { companyId: input.companyId },
          },
        },
      });
      return u;
    });

    return {
      success: true,
      userId: user.id,
      message: "Signup submitted. Pending HR approval.",
    };
  }
}
