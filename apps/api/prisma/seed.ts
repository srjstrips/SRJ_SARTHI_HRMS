import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  const company = await prisma.company.upsert({
    where: { name: "SRJ STRIPS" },
    update: {},
    create: { name: "SRJ STRIPS", shortName: "SRJ" },
  });

  const prod = await prisma.department.upsert({
    where: { companyId_name: { companyId: company.id, name: "Production" } },
    update: {},
    create: { name: "Production", companyId: company.id },
  });

  await prisma.subDepartment.upsert({
    where: { departmentId_name: { departmentId: prod.id, name: "HBM" } },
    update: {},
    create: { name: "HBM", departmentId: prod.id },
  });

  const passwordHash = await argon2.hash("admin123");
  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      name: "Super Admin",
      username: "admin",
      passwordHash,
      role: "super_admin",
      status: "active",
    },
  });

  console.log("Seeded. Login: admin / admin123");
}

main().finally(() => prisma.$disconnect());
