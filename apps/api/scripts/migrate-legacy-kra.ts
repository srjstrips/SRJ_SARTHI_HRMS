/**
 * Import KRA history from the legacy PHP HRMS dump as personal KRA points. Safe to re-run.
 * Requires users to have been imported first (User.legacyId) and their roles to be correct.
 *
 *   fixed_kra_points       -> KraPoint (userId = HOD, legacyKey "hod:<id>")
 *   head_fixed_kra_points  -> KraPoint (userId = employee, legacyKey "head:<id>")
 *   hod_kra_self_ratings   -> HodKraSelfRating (self + director rating)
 *   head_kra_self_ratings  -> SelfRating (self + HOD rating)
 *   hod_overall_ratings    -> HodOverallRating
 * Not imported: head_overall_ratings (month stored as just a year; totals are recomputed from
 * per-point ratings), the older self_ratings tables, attached files, and data of deleted users.
 *
 * Usage (from apps/api):
 *   tsx scripts/migrate-legacy-kra.ts --file ../../hrms_backup.sql          # dry run
 *   tsx scripts/migrate-legacy-kra.ts --file ../../hrms_backup.sql --real
 */
import { PrismaClient, Role } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import { decodeEntities, readTable, type Obj } from "./legacy-dump";

const args = process.argv.slice(2);
const real = args.includes("--real");
const fileIdx = args.indexOf("--file");
const sqlFile = fileIdx >= 0 ? args[fileIdx + 1] : "../../hrms_backup.sql";

const text = (v: Obj[string]) => (v == null || String(v).trim() === "" ? null : decodeEntities(String(v).trim()));
const num = (v: Obj[string]) => (v == null || v === "" ? null : Number(v));
const byId = (a: Obj, b: Obj) => Number(a.id) - Number(b.id);

type Owner = { id: number; role: Role; departmentId: number | null; name: string };

async function main() {
  const abs = path.resolve(sqlFile);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);
  const sql = fs.readFileSync(abs, "utf8");
  const prisma = real ? new PrismaClient() : null;

  // legacy user id -> current user
  const owners = new Map<number, Owner>();
  if (prisma) {
    const users = await prisma.user.findMany({
      where: { legacyId: { not: null } },
      select: { id: true, legacyId: true, role: true, departmentId: true, name: true },
    });
    users.forEach((u) => owners.set(u.legacyId!, { id: u.id, role: u.role, departmentId: u.departmentId, name: u.name }));
  } else {
    readTable(sql, "users").forEach((u) =>
      owners.set(Number(u.id), { id: Number(u.id), role: Role.employee, departmentId: null, name: String(u.name) }),
    );
  }

  const skipped = new Map<string, number>();
  const skip = (reason: string) => skipped.set(reason, (skipped.get(reason) ?? 0) + 1);
  const perPerson = new Map<string, { points: number; hodRatings: number; ratings: number; overall: number }>();
  const tally = (name: string, k: "points" | "hodRatings" | "ratings" | "overall") => {
    const p = perPerson.get(name) ?? { points: 0, hodRatings: 0, ratings: 0, overall: 0 };
    p[k]++;
    perPerson.set(name, p);
  };

  // ---- KRA points -------------------------------------------------------
  // "<kind>:<legacy owner id>:<point no>" -> KraPoint.id (or a placeholder in dry run)
  const pointIds = new Map<string, number>();
  for (const [table, ownerCol, kind] of [
    ["fixed_kra_points", "hod_id", "hod"],
    ["head_fixed_kra_points", "head_id", "head"],
  ] as const) {
    for (const r of readTable(sql, table).sort(byId)) {
      const owner = owners.get(Number(r[ownerCol]));
      if (!owner) {
        skip(`${table}: owner no longer exists`);
        continue;
      }
      const legacyKey = `${kind}:${r.id}`;
      const data = {
        userId: owner.id,
        role: owner.role,
        departmentId: owner.departmentId,
        pointNo: num(r.kra_point_id),
        pointText: text(r.kra_name) ?? `KRA ${r.kra_point_id}`,
        matrix: text(r.matrix),
        target: text(r.target),
        weight: num(r.rating_weight) ?? 0,
        active: true,
      };
      let id = Number(r.id);
      if (prisma) {
        id = (await prisma.kraPoint.upsert({ where: { legacyKey }, create: { ...data, legacyKey }, update: data })).id;
      }
      pointIds.set(`${kind}:${r[ownerCol]}:${r.kra_point_id}`, id);
      tally(owner.name, "points");
    }
  }

  // ---- HOD monthly ratings (self + director) ----------------------------
  for (const r of readTable(sql, "hod_kra_self_ratings").sort(byId)) {
    const owner = owners.get(Number(r.hod_id));
    if (!owner) { skip("hod_kra_self_ratings: owner no longer exists"); continue; }
    const kraPointId = pointIds.get(`hod:${r.hod_id}:${r.kra_point_id}`);
    if (kraPointId == null) { skip("hod_kra_self_ratings: no matching KRA point"); continue; }
    const ratingMonth = String(r.rating_month);
    const data = {
      selfRating: num(r.self_rating),
      directorRating: num(r.director_rating),
      achieved: text(r.achieved),
      timeline: text(r.timeline),
      comments: text(r.comments),
      directorComments: text(r.director_comments),
      legacyId: Number(r.id),
    };
    // Later rows win when the old site saved the same point/month twice.
    if (prisma) {
      await prisma.hodKraSelfRating.upsert({
        where: { hodUserId_kraPointId_ratingMonth: { hodUserId: owner.id, kraPointId, ratingMonth } },
        create: { hodUserId: owner.id, kraPointId, ratingMonth, ...data },
        update: data,
      });
    }
    tally(owner.name, "hodRatings");
  }

  // ---- Employee ("head") monthly ratings (self + HOD) ---------------------
  for (const r of readTable(sql, "head_kra_self_ratings").sort(byId)) {
    const owner = owners.get(Number(r.head_id));
    if (!owner) { skip("head_kra_self_ratings: owner no longer exists"); continue; }
    const kraPointId = pointIds.get(`head:${r.head_id}:${r.kra_point_id}`);
    if (kraPointId == null) { skip("head_kra_self_ratings: no matching KRA point"); continue; }
    const ratingMonth = String(r.rating_month);
    const hodRating = num(r.HOD_rating);
    const data = {
      selfRating: num(r.self_rating),
      hodRating,
      hodPercentage: hodRating,
      achievement: text(r.achieved),
      timeline: text(r.timeline),
      comments: text(r.comments),
      hodRemark: text(r.hod_comments),
      legacyId: Number(r.id),
    };
    if (prisma) {
      await prisma.selfRating.upsert({
        where: { empUserId_kraPointId_ratingMonth: { empUserId: owner.id, kraPointId, ratingMonth } },
        create: { empUserId: owner.id, kraPointId, ratingMonth, ...data },
        update: data,
      });
    }
    tally(owner.name, "ratings");
  }

  // ---- HOD monthly overall (director's verdict) ---------------------------
  for (const r of readTable(sql, "hod_overall_ratings").sort(byId)) {
    const owner = owners.get(Number(r.user_id));
    if (!owner) { skip("hod_overall_ratings: owner no longer exists"); continue; }
    const ratingMonth = String(r.rating_month);
    const data = { selfPercentage: num(r.self_percentage), directorPercentage: num(r.Director_percentage) };
    if (prisma) {
      await prisma.hodOverallRating.upsert({
        where: { hodUserId_ratingMonth: { hodUserId: owner.id, ratingMonth } },
        create: { hodUserId: owner.id, ratingMonth, ...data },
        update: data,
      });
    }
    tally(owner.name, "overall");
  }

  console.log(`\n${real ? "Imported/updated" : "Would import"} per person:`);
  console.log("  points  hod-ratings  emp-ratings  overall  person");
  for (const [name, p] of [...perPerson.entries()].sort()) {
    console.log(`  ${String(p.points).padStart(6)}  ${String(p.hodRatings).padStart(11)}  ${String(p.ratings).padStart(11)}  ${String(p.overall).padStart(7)}  ${name}`);
  }
  console.log("\nSkipped:");
  if (!skipped.size) console.log("  nothing");
  skipped.forEach((n, reason) => console.log(`  ${String(n).padStart(4)}  ${reason}`));
  if (prisma) {
    const hodsWithoutHodRole = [...perPerson.keys()].filter((name) =>
      [...owners.values()].some((o) => o.name === name && o.role === Role.employee),
    );
    if (hodsWithoutHodRole.length) {
      console.log(`\nNote: these people have imported KRA but role "employee": ${hodsWithoutHodRole.join(", ")}`);
    }
  }
  console.log(real ? "\nDone." : "\n*** DRY RUN — nothing written. Add --real to import. ***");
  await prisma?.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
