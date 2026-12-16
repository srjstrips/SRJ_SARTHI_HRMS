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

  const hrDept = await prisma.department.upsert({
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

  // helper: create user + map to company
  async function createUser(data: {
    username: string;
    name: string;
    role: "super_admin" | "director" | "hr" | "hod" | "sub_hod" | "employee";
    designation?: string;
    departmentId?: number;
    firstName: string;
    lastName: string;
    gender: string;
    contactNumber: string;
    employeeId: string;
  }) {
    const user = await prisma.user.upsert({
      where: { username: data.username },
      update: {},
      create: {
        name: data.name,
        username: data.username,
        passwordHash: pw,
        role: data.role,
        status: "active",
        designation: data.designation,
        departmentId: data.departmentId,
      },
    });

    // map to company
    await prisma.companyUserMap.upsert({
      where: { companyId_userId: { companyId: company.id, userId: user.id } },
      update: {},
      create: { companyId: company.id, userId: user.id },
    });

    // employee profile
    await prisma.employeeProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        firstName: data.firstName,
        lastName: data.lastName,
        gender: data.gender,
        contactNumber: data.contactNumber,
        employeeId: data.employeeId,
      },
    });

    return user;
  }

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
  await createUser({
    username: "test.director",
    name: "Rajesh Mehta",
    role: "director",
    designation: "Director",
    firstName: "Rajesh",
    lastName: "Mehta",
    gender: "male",
    contactNumber: "9000000001",
    employeeId: "EMP001",
  });

  // ── HR ───────────────────────────────────────────────────────────────────
  await createUser({
    username: "test.hr",
    name: "Priya Sharma",
    role: "hr",
    designation: "HR Manager",
    departmentId: hrDept.id,
    firstName: "Priya",
    lastName: "Sharma",
    gender: "female",
    contactNumber: "9000000002",
    employeeId: "EMP002",
  });

  // ── HOD ──────────────────────────────────────────────────────────────────
  await createUser({
    username: "test.hod",
    name: "Amit Verma",
    role: "hod",
    designation: "Head of Department",
    departmentId: prod.id,
    firstName: "Amit",
    lastName: "Verma",
    gender: "male",
    contactNumber: "9000000003",
    employeeId: "EMP003",
  });

  // ── Employee ─────────────────────────────────────────────────────────────
  await createUser({
    username: "test.employee",
    name: "Sunita Patil",
    role: "employee",
    designation: "Production Operator",
    departmentId: prod.id,
    firstName: "Sunita",
    lastName: "Patil",
    gender: "female",
    contactNumber: "9000000004",
    employeeId: "EMP004",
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
