/**
 * Import SOPs from the legacy PHP HRMS dump. Safe to re-run (upserts on SopSubmission.legacyId).
 * Requires users to have been imported first (User.legacyId).
 *
 * Usage (from apps/api):
 *   tsx scripts/migrate-legacy-sops.ts --file ../../hrms_backup.sql            # dry run
 *   tsx scripts/migrate-legacy-sops.ts --file ../../hrms_backup.sql --real
 *   ... --orphan-owner 532=Rajat --orphan-owner 540=Mangesh   # reassign SOPs of deleted old users
 *   ... --orphan-owner <username>   # reassign all SOPs whose owner no longer exists to one user
 *
 * Attached files (pdf_path) are not imported; they live on the old server.
 */
import { PrismaClient, SopStatus } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import { readTable, toDate, type Obj } from "./legacy-dump";

const args = process.argv.slice(2);
const real = args.includes("--real");
const argValue = (flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const sqlFile = argValue("--file") ?? "../../hrms_backup.sql";
// "oldUserId=username" reassigns one deleted user's SOPs; a bare "username" reassigns all orphans.
const orphanArgs = args.flatMap((a, i) => (a === "--orphan-owner" && args[i + 1] ? [args[i + 1]] : []));
const orphanByOldId = new Map<number, string>();
let orphanDefault: string | undefined;
for (const v of orphanArgs) {
  const m = v.match(/^(\d+)=(.+)$/);
  if (m) orphanByOldId.set(Number(m[1]), m[2]);
  else orphanDefault = v;
}

const STATUS: Record<string, SopStatus> = {
  draft: SopStatus.draft,
  submitted: SopStatus.submitted,
  reviewed: SopStatus.reviewed,
  approved: SopStatus.approved,
  hod_rejected: SopStatus.hod_rejected,
  director_rejected: SopStatus.director_rejected,
  rejected: SopStatus.hod_rejected,
};

// The PHP app stored text HTML-escaped; React escapes on render, so store plain text.
let decodedCount = 0;
function decode(s: string): string {
  const out = s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  if (out !== s) decodedCount++;
  return out;
}
function decodeDeep(v: unknown): unknown {
  if (typeof v === "string") return decode(v);
  if (Array.isArray(v)) return v.map(decodeDeep);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decodeDeep(x)]));
  }
  return v;
}
const text = (v: Obj[string]) => (v == null || v === "" ? null : decode(String(v)));
const json = (v: Obj[string]) => {
  if (v == null || v === "") return undefined;
  try {
    return decodeDeep(JSON.parse(String(v))) as object;
  } catch {
    return undefined;
  }
};
const num = (v: Obj[string]) => (v == null || v === "" ? null : Number(v));

async function main() {
  const abs = path.resolve(sqlFile);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);
  const sql = fs.readFileSync(abs, "utf8");
  const sops = readTable(sql, "sop_submissions");
  console.log(`Read ${sops.length} SOPs from ${abs}`);

  const prisma = real ? new PrismaClient() : null;

  // legacy user id -> new user id
  const userMap = new Map<number, number>();
  if (prisma) {
    const users = await prisma.user.findMany({ where: { legacyId: { not: null } }, select: { id: true, legacyId: true } });
    users.forEach((u) => userMap.set(u.legacyId!, u.id));
  } else {
    // Dry run without a database: treat every user present in the dump as mapped.
    readTable(sql, "users").forEach((u) => userMap.set(Number(u.id), Number(u.id)));
  }

  // Resolve reassignment usernames up front so a typo fails before anything is written.
  const orphanIds = new Map<string, number>();
  if (prisma) {
    for (const username of new Set([...orphanByOldId.values(), ...(orphanDefault ? [orphanDefault] : [])])) {
      const u = await prisma.user.findUnique({ where: { username }, select: { id: true } });
      if (!u) throw new Error(`--orphan-owner: no user "${username}"`);
      orphanIds.set(username, u.id);
    }
  }

  let imported = 0;
  const skipped: string[] = [];
  const byStatus: Record<string, number> = {};

  for (const s of sops) {
    const legacyId = Number(s.id);
    const title = text(s.sop_title) ?? "(untitled)";
    const status = STATUS[String(s.hod_approval ?? "draft").trim().toLowerCase()];
    if (!status) {
      skipped.push(`#${legacyId} "${title}": unknown status "${s.hod_approval}"`);
      continue;
    }

    let ownerId = userMap.get(Number(s.emp_id));
    let reassignedTo: string | undefined;
    if (ownerId == null) {
      reassignedTo = orphanByOldId.get(Number(s.emp_id)) ?? orphanDefault;
      if (!reassignedTo) {
        skipped.push(`#${legacyId} "${title}": owner (old user ${s.emp_id}, ${s.employee_name}) no longer exists`);
        continue;
      }
      ownerId = orphanIds.get(reassignedTo) ?? -1; // -1 only in a dry run
    }
    const legacyHod = num(s.hod_id);
    const legacyDirector = num(s.director_id);

    const data = {
      ownerId,
      title,
      sopDepartment: text(s.sop_department) ?? "",
      sopNo: text(s.sop_no) ?? "",
      issueNo: text(s.issue_no),
      revisionNo: text(s.revision_no),
      issueDate: toDate(s.issue_date),
      reviewDate: toDate(s.review_date),
      effectiveDate: toDate(s.effective_date),
      purposeObjective: text(s.purpose_objective),
      scopeText: text(s.scope_text),
      definitionsJson: json(s.definitions_json),
      raciJson: json(s.raci_json),
      precautionsJson: json(s.precautions_json),
      procedureJson: json(s.procedure_json),
      documentsJson: json(s.documents_json),
      flowchartText: text(s.flowchart_text),
      referenceStandard: text(s.reference_standard),
      preparedJson: json(s.prepared_json),
      reviewedJson: json(s.reviewed_json),
      approvedJson: json(s.approved_json),
      hodId: legacyHod != null ? userMap.get(legacyHod) ?? null : null,
      hodRemark: text(s.hod_remark),
      hodApproval: status,
      hodApprovedAt: toDate(s.hod_approved_at),
      reviewedByHodAt: toDate(s.reviewed_by_hod_at),
      directorId: legacyDirector != null ? userMap.get(legacyDirector) ?? null : null,
      directorRemark: text(s.director_remark),
      directorApprovedAt: toDate(s.director_approved_at),
      submittedAt: toDate(s.submitted_at),
    };

    byStatus[status] = (byStatus[status] ?? 0) + 1;
    if (prisma) {
      const createdAt = toDate(s.created_at) ?? undefined;
      await prisma.sopSubmission.upsert({
        where: { legacyId },
        create: { ...data, legacyId, createdAt },
        update: data,
      });
    } else {
      console.log(
        `  #${legacyId} [${status}] ${title.slice(0, 60)}${s.pdf_path ? "  (had attached file)" : ""}${reassignedTo ? `  -> owner ${reassignedTo} (was ${s.employee_name})` : ""}`,
      );
    }
    imported++;
  }

  console.log(`\n${real ? "Imported/updated" : "Would import"}: ${imported}`, byStatus);
  console.log(`Text fields with HTML entities decoded: ${decodedCount}`);
  console.log(`Skipped: ${skipped.length}`);
  skipped.forEach((m) => console.log(`  - ${m}`));
  console.log(real ? "\nDone." : "\n*** DRY RUN — nothing written. Add --real to import. ***");
  await prisma?.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
