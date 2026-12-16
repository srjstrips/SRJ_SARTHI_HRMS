// Import tasks from old MySQL dump into new PostgreSQL via Prisma
// Run: node import-tasks.cjs
'use strict';

const fs = require('fs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const DUMP = 'C:/Users/chait/Downloads/hrms_backup.sql/hrms_backup.sql';

// ─── Parse SQL VALUES ────────────────────────────────────────────────────────
function extractInserts(sql, tableName) {
  const re = new RegExp(`INSERT INTO \`${tableName}\` VALUES ([\\s\\S]+?);\\n`, 'g');
  const rows = [];
  let m;
  while ((m = re.exec(sql)) !== null) {
    // Parse each row using a simple state machine
    const valStr = m[1];
    let i = 0, depth = 0, cur = [], row = [], inStr = false, strChar = '';
    while (i < valStr.length) {
      const c = valStr[i];
      if (!inStr && (c === "'" || c === '"')) { inStr = true; strChar = c; cur.push(c); }
      else if (inStr && c === '\\') { cur.push(c); cur.push(valStr[++i]); }
      else if (inStr && c === strChar) { inStr = false; cur.push(c); }
      else if (!inStr && c === '(') {
        if (depth === 0) cur = [];
        else cur.push(c);
        depth++;
      } else if (!inStr && c === ')') {
        depth--;
        if (depth === 0) { row.push(cur.join('').trim()); rows.push(row); row = []; cur = []; }
        else cur.push(c);
      } else if (!inStr && c === ',' && depth === 1) { row.push(cur.join('').trim()); cur = []; }
      else cur.push(c);
      i++;
    }
  }
  return rows;
}

function unquote(v) {
  if (!v || v === 'NULL') return null;
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\').replace(/\\n/g, '\n');
  return v;
}

function toDate(v) {
  const s = unquote(v);
  if (!s) return null;
  try { return new Date(s); } catch { return null; }
}

// ─── Status mapping ──────────────────────────────────────────────────────────
function mapStatus(s) {
  const v = (s || '').toLowerCase();
  if (v === 'completed') return 'completed';
  if (v === 'in progress') return 'in_progress';
  if (v === 'cancel' || v === 'not important') return 'cancelled';
  return 'pending';
}

function mapPriority(p) {
  const v = (p || '').toLowerCase();
  if (v === 'high') return 'high';
  if (v === 'low') return 'low';
  return 'medium';
}

async function main() {
  const sql = fs.readFileSync(DUMP, 'utf8');

  // ─── Build old-user-id → new-user-id map ─────────────────────────────────
  console.log('Building user ID map...');
  const oldUsers = extractInserts(sql, 'users');
  // old users table: id, name, role, department, username(first_name?), email, phone, ...
  // col 0=id, 1=name, 2=role, 3=department, 4=username_or_firstname, 5=email
  const oldIdToUsername = {};
  for (const row of oldUsers) {
    const id = unquote(row[0]);
    const name = unquote(row[1]);
    // username in old system = first word of name lowercased or col4
    const username = unquote(row[4]) || (name ? name.split(' ')[0] : null);
    if (id && username) oldIdToUsername[id] = username.toLowerCase();
  }

  // Get all new users
  const newUsers = await prisma.user.findMany({ select: { id: true, username: true, name: true } });
  const usernameToNewId = {};
  const nameToNewId = {};
  for (const u of newUsers) {
    usernameToNewId[u.username.toLowerCase()] = u.id;
    nameToNewId[u.name.toLowerCase()] = u.id;
  }

  function resolveOldId(oldId) {
    if (!oldId) return null;
    const username = oldIdToUsername[String(oldId)];
    if (!username) return null;
    return usernameToNewId[username] || null;
  }

  // Admin fallback for unresolved
  const adminId = newUsers.find(u => u.username === 'admin')?.id || newUsers[0]?.id;

  // ─── Parse tasks ──────────────────────────────────────────────────────────
  console.log('Parsing tasks...');
  const taskRows = extractInserts(sql, 'tasks');
  console.log(`Found ${taskRows.length} tasks`);

  // col: 0=id,1=title,2=description,3=status,4=priority,5=department,
  //      6=assigned_to(csv of old IDs),7=assigned_by,8=assigned_by_name,
  //      9=department_id,10=due_date,11=completed_date,12=created_at,
  //      13=from_date,14=in_progress_date,15=attachments,16=Reasons,...

  let created = 0, skipped = 0;

  for (const row of taskRows) {
    const title = unquote(row[1]);
    if (!title) { skipped++; continue; }

    const description = unquote(row[2]);
    const statusRaw = unquote(row[3]);
    const priorityRaw = unquote(row[4]);
    const assignedToRaw = unquote(row[6]); // comma-separated old IDs
    const assignedByOldId = unquote(row[7]);
    const dueDate = toDate(row[10]);
    const completedDate = toDate(row[11]);
    const createdAt = toDate(row[12]) || new Date();

    const assignedById = resolveOldId(assignedByOldId) || adminId;

    // assigned_to can be comma-separated IDs or usernames
    const assignedToIds = (assignedToRaw || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => resolveOldId(s))
      .filter(Boolean);

    // If no assignees resolved, assign to admin
    const targets = assignedToIds.length > 0 ? assignedToIds : [adminId];

    const status = mapStatus(statusRaw);
    const priority = mapPriority(priorityRaw);

    // Create one Task row per assignee (same as old system multi-assign)
    for (const assignedToId of targets) {
      try {
        await prisma.task.create({
          data: {
            title: title.substring(0, 500),
            description: description?.substring(0, 5000) || null,
            status,
            priority,
            assignedById,
            assignedToId,
            dueDate,
            completedAt: completedDate,
            createdAt,
          },
        });
        created++;
      } catch (e) {
        console.error(`Task "${title.substring(0,50)}" error:`, e.message);
        skipped++;
      }
    }
  }

  console.log(`\n✅ Done: ${created} tasks created, ${skipped} skipped`);
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
