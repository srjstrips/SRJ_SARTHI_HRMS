/**
 * One-shot migration: old PHP MySQL HRMS dump → new Postgres Prisma schema.
 *
 * Usage (from apps/api):
 *   tsx scripts/migrate-legacy.ts --file ../../hrms_backup.sql --dry-run
 *   tsx scripts/migrate-legacy.ts --file ../../hrms_backup.sql --real
 *
 * Idempotent: uses legacyId on Company/Department/Designation/User.
 */
import { PrismaClient, Role } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import { extractColumns, extractInsertTuples, rowToObj, toDate } from "./legacy-dump";

// -------------------------- CLI --------------------------
const args = process.argv.slice(2);
const dryRun = !args.includes("--real");
// Dry-run never talks to Postgres, so skip instantiating Prisma (no DATABASE_URL needed locally).
const prisma: PrismaClient = dryRun ? (null as unknown as PrismaClient) : new PrismaClient();
const fileIdx = args.indexOf("--file");
const sqlFile = fileIdx >= 0 ? args[fileIdx + 1] : "../../hrms_backup.sql";

function log(...a: unknown[]) {
  console.log(...a);
}

// --------------------- role mapping ---------------------
function mapRole(raw: string | null): Role {
  if (!raw) return Role.employee;
  const r = raw.trim().toLowerCase();
  if (r === "director") return Role.director;
  if (r === "admin" || r === "administrator" || r === "super admin" || r === "superadmin")
    return Role.super_admin;
  if (r === "hod") return Role.hod;
  if (r === "hr") return Role.hr;
  if (r === "sub_hod" || r === "sub hod") return Role.sub_hod;
  return Role.employee;
}

// --------------------- main ---------------------
async function main() {
  const abs = path.resolve(sqlFile);
  log(`Reading dump: ${abs}`);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);
  const sql = fs.readFileSync(abs, "utf8");

  // -------- companies --------
  const companyCols = extractColumns(sql, "companies");
  const companyRows = extractInsertTuples(sql, "companies").map((r) =>
    rowToObj(companyCols, r),
  );
  log(`\n[companies] parsed ${companyRows.length} rows`);

  const companyIdMap = new Map<number, number>(); // old → new
  for (const r of companyRows) {
    const legacyId = r.id as number;
    const name = (r.name as string)?.trim();
    const shortName = (r.short_name as string | null) ?? null;
    if (!name) continue;
    if (dryRun) {
      log(`  would upsert company: ${legacyId} ${name} (${shortName ?? "-"})`);
      companyIdMap.set(legacyId, legacyId);
      continue;
    }
    const existing = await prisma.company.findFirst({
      where: { OR: [{ legacyId }, { name }] },
    });
    const saved = existing
      ? await prisma.company.update({
          where: { id: existing.id },
          data: { legacyId, shortName: shortName ?? existing.shortName },
        })
      : await prisma.company.create({ data: { legacyId, name, shortName } });
    companyIdMap.set(legacyId, saved.id);
  }

  // -------- departments --------
  const deptCols = extractColumns(sql, "departments");
  const deptRows = extractInsertTuples(sql, "departments").map((r) =>
    rowToObj(deptCols, r),
  );
  log(`\n[departments] parsed ${deptRows.length} rows`);

  const deptIdMap = new Map<number, number>();
  for (const r of deptRows) {
    const legacyId = r.id as number;
    const name = (r.name as string)?.trim();
    const legacyCompanyId = r.company_id as number | null;
    if (!name) continue;
    const newCompanyId = legacyCompanyId ? companyIdMap.get(legacyCompanyId) : undefined;
    if (!newCompanyId) {
      log(`  skip dept "${name}" (legacyId=${legacyId}) — no company mapping`);
      continue;
    }
    if (dryRun) {
      log(`  would upsert dept: ${legacyId} ${name} → company ${newCompanyId}`);
      deptIdMap.set(legacyId, legacyId);
      continue;
    }
    const existing = await prisma.department.findFirst({
      where: {
        OR: [{ legacyId }, { companyId: newCompanyId, name }],
      },
    });
    const saved = existing
      ? await prisma.department.update({
          where: { id: existing.id },
          data: { legacyId },
        })
      : await prisma.department.create({
          data: { legacyId, name, companyId: newCompanyId },
        });
    deptIdMap.set(legacyId, saved.id);
  }

  // -------- designations --------
  const desigCols = extractColumns(sql, "designations");
  const desigRows = extractInsertTuples(sql, "designations").map((r) =>
    rowToObj(desigCols, r),
  );
  log(`\n[designations] parsed ${desigRows.length} rows`);

  for (const r of desigRows) {
    const legacyId = r.id as number;
    const name = (r.name as string)?.trim();
    if (!name) continue;
    if (dryRun) {
      log(`  would upsert designation: ${legacyId} ${name}`);
      continue;
    }
    const existing = await prisma.designation.findFirst({
      where: { OR: [{ legacyId }, { name }] },
    });
    if (existing) {
      await prisma.designation.update({
        where: { id: existing.id },
        data: { legacyId },
      });
    } else {
      await prisma.designation.create({ data: { legacyId, name } });
    }
  }

  // -------- users --------
  const userCols = extractColumns(sql, "users");
  const userRows = extractInsertTuples(sql, "users").map((r) =>
    rowToObj(userCols, r),
  );
  log(`\n[users] parsed ${userRows.length} rows`);

  const roleCounts: Record<string, number> = {};
  let skippedNoUsername = 0;
  let skippedDup = 0;
  let droppedEmailDup = 0;
  const seenUsernames = new Set<string>();
  const seenEmails = new Set<string>();

  // Pre-scan existing emails in DB to avoid collisions on re-run.
  // Map email → legacyId so a re-run of the same row doesn't dedup itself.
  const emailOwner = new Map<string, number | null>();
  if (!dryRun) {
    const existingEmails = await prisma.user.findMany({
      where: { email: { not: null } },
      select: { email: true, legacyId: true },
    });
    for (const e of existingEmails) {
      if (e.email) emailOwner.set(e.email.toLowerCase(), e.legacyId);
    }
  }

  for (const r of userRows) {
    const legacyId = r.id as number;
    const username = ((r.username as string) ?? "").trim();
    const name = ((r.name as string) ?? username).trim();
    let email = (r.email as string | null)?.trim().toLowerCase() || null;
    if (email) {
      // Drop if already seen in this run, or already in DB under a DIFFERENT legacyId.
      const dbOwner = emailOwner.get(email);
      const inRun = seenEmails.has(email);
      const ownedByOther = dbOwner != null && dbOwner !== legacyId;
      if (inRun || ownedByOther) {
        droppedEmailDup++;
        email = null;
      } else {
        seenEmails.add(email);
      }
    }
    const rawRole = r.role as string | null;
    const role = mapRole(rawRole);
    roleCounts[role] = (roleCounts[role] ?? 0) + 1;

    if (!username) {
      skippedNoUsername++;
      continue;
    }
    if (seenUsernames.has(username.toLowerCase())) {
      skippedDup++;
      log(`  skip duplicate username in dump: ${username} (legacyId=${legacyId})`);
      continue;
    }
    seenUsernames.add(username.toLowerCase());

    const legacyDeptId = r.department_id as number | null;
    const newDeptId = legacyDeptId ? deptIdMap.get(legacyDeptId) : undefined;

    const contactNumber = (r.contact_number as string | null)?.trim() || null;
    const employeeId = (r.employee_id as string | null)?.trim() || null;
    const statusRaw = (r.status as string | null)?.toLowerCase();
    const status = statusRaw === "pending" ? "pending" : "active";
    const designation = (r.designation as string | null)?.trim() || null;
    const bcryptHash = (r.password as string | null) || null;

    if (dryRun) {
      log(
        `  would upsert user: #${legacyId} "${username}" (${name}) role=${role} dept=${newDeptId ?? "-"} status=${status}`,
      );
      continue;
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ legacyId }, { username }] },
    });

    const data = {
      legacyId,
      name: name || username,
      username,
      email,
      role,
      status: status as "pending" | "active",
      designation,
      departmentId: newDeptId ?? null,
      passwordHash: "", // force bcrypt fallback path on login
      legacyPasswordHash: bcryptHash,
    };

    const user = existing
      ? await prisma.user.update({ where: { id: existing.id }, data })
      : await prisma.user.create({ data });

    // Profile
    const dob = toDate(r.dob as string | null);
    const doj = toDate(r.doj as string | null);
    const dol = toDate(r.dol as string | null);
    const aadhaarNo =
      (r.aadhaar as string | null) || (r.aadhaar_no as string | null) || null;

    await prisma.employeeProfile.upsert({
      where: { userId: user.id },
      update: {
        firstName: name.split(" ")[0] || username,
        lastName: name.split(" ").slice(1).join(" ") || null,
        contactNumber,
        employeeId,
        dob,
        doj,
        dol,
        aadhaarNo,
      },
      create: {
        userId: user.id,
        firstName: name.split(" ")[0] || username,
        lastName: name.split(" ").slice(1).join(" ") || null,
        contactNumber,
        employeeId,
        dob,
        doj,
        dol,
        aadhaarNo,
      },
    });

    // CompanyUserMap
    const legacyCompanyId = r.company_id as number | null;
    const newCompanyId = legacyCompanyId
      ? companyIdMap.get(legacyCompanyId)
      : undefined;
    if (newCompanyId) {
      await prisma.companyUserMap.upsert({
        where: {
          companyId_userId: { companyId: newCompanyId, userId: user.id },
        },
        update: {},
        create: { companyId: newCompanyId, userId: user.id },
      });
    }
  }

  log(`\nRole breakdown:`, roleCounts);
  log(
    `Skipped: ${skippedNoUsername} (no username), ${skippedDup} (dup username in dump)`,
  );
  log(`Emails dropped due to duplicates: ${droppedEmailDup}`);
  log(dryRun ? "\n*** DRY RUN — no writes performed ***" : "\n✓ Migration complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    if (prisma) return prisma.$disconnect();
  });
