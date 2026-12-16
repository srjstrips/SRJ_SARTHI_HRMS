import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  // ── Company ──────────────────────────────────────────────────────────────
  const company = await prisma.company.upsert({
    where: { name: "SRJ STRIPS" },
    update: {},
    create: { name: "SRJ STRIPS", shortName: "SRJ" },
  });

  // ── Departments ──────────────────────────────────────────────────────────
  const prod = await prisma.department.upsert({
    where: { companyId_name: { companyId: company.id, name: "Production" } },
    update: {},
    create: { name: "Production", companyId: company.id },
  });

  const hr = await prisma.department.upsert({
    where: { companyId_name: { companyId: company.id, name: "Human Resources" } },
    update: {},
    create: { name: "Human Resources", companyId: company.id },
  });

  await prisma.subDepartment.upsert({
    where: { departmentId_name: { departmentId: prod.id, name: "HBM" } },
    update: {},
    create: { name: "HBM", departmentId: prod.id },
  });

  const pw = await argon2.hash("Test@1234");

  // ── Super Admin ──────────────────────────────────────────────────────────
  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      name: "Super Admin",
      username: "admin",
      passwordHash: pw,
      role: "super_admin",
      status: "active",
    },
  });

  // ── Director ─────────────────────────────────────────────────────────────
  const director = await prisma.user.upsert({
    where: { username: "test.director" },
    update: {},
    create: {
      name: "Rajesh Mehta",
      username: "test.director",
      passwordHash: pw,
      role: "director",
      status: "active",
      companyId: company.id,
    },
  });
  await prisma.employeeProfile.upsert({
    where: { userId: director.id },
    update: {},
    create: {
      userId: director.id,
      firstName: "Rajesh",
      lastName: "Mehta",
      gender: "male",
      contactNumber: "9000000001",
      employeeId: "EMP001",
      designation: "Director",
    },
  });

  // ── HR ───────────────────────────────────────────────────────────────────
  const hrUser = await prisma.user.upsert({
    where: { username: "test.hr" },
    update: {},
    create: {
      name: "Priya Sharma",
      username: "test.hr",
      passwordHash: pw,
      role: "hr",
      status: "active",
      companyId: company.id,
      departmentId: hr.id,
    },
  });
  await prisma.employeeProfile.upsert({
    where: { userId: hrUser.id },
    update: {},
    create: {
      userId: hrUser.id,
      firstName: "Priya",
      lastName: "Sharma",
      gender: "female",
      contactNumber: "9000000002",
      employeeId: "EMP002",
      designation: "HR Manager",
    },
  });

  // ── HOD ──────────────────────────────────────────────────────────────────
  const hodUser = await prisma.user.upsert({
    where: { username: "test.hod" },
    update: {},
    create: {
      name: "Amit Verma",
      username: "test.hod",
      passwordHash: pw,
      role: "hod",
      status: "active",
      companyId: company.id,
      departmentId: prod.id,
    },
  });
  await prisma.employeeProfile.upsert({
    where: { userId: hodUser.id },
    update: {},
    create: {
      userId: hodUser.id,
      firstName: "Amit",
      lastName: "Verma",
      gender: "male",
      contactNumber: "9000000003",
      employeeId: "EMP003",
      designation: "Head of Department - Production",
    },
  });

  // ── Employee ─────────────────────────────────────────────────────────────
  const emp = await prisma.user.upsert({
    where: { username: "test.employee" },
    update: {},
    create: {
      name: "Sunita Patil",
      username: "test.employee",
      passwordHash: pw,
      role: "employee",
      status: "active",
      companyId: company.id,
      departmentId: prod.id,
    },
  });
  await prisma.employeeProfile.upsert({
    where: { userId: emp.id },
    update: {},
    create: {
      userId: emp.id,
      firstName: "Sunita",
      lastName: "Patil",
      gender: "female",
      contactNumber: "9000000004",
      employeeId: "EMP004",
      designation: "Production Operator",
    },
  });

  console.log(`
✅ Seed complete — SRJ STRIPS

Test accounts (password: Test@1234):
┌─────────────────┬──────────────────┬──────────────┐
│ Role            │ Username         │ Password     │
├─────────────────┼──────────────────┼──────────────┤
│ super_admin     │ admin            │ Test@1234    │
│ director        │ test.director    │ Test@1234    │
│ hr              │ test.hr          │ Test@1234    │
│ hod             │ test.hod         │ Test@1234    │
│ employee        │ test.employee    │ Test@1234    │
└─────────────────┴──────────────────┴──────────────┘
  `);
}

main().finally(() => prisma.$disconnect());
