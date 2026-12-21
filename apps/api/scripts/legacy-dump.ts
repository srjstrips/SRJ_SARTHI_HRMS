// Minimal reader for the legacy PHP HRMS mysqldump (one multi-row INSERT per table).
// Not a full SQL parser — tuned for mysqldump output.

export type Row = Array<string | number | null>;
export type Obj = Record<string, string | number | null>;

export function extractInsertTuples(sql: string, table: string): Row[] {
  const marker = `INSERT INTO \`${table}\` VALUES `;
  const start = sql.indexOf(marker);
  if (start < 0) return [];
  const bodyStart = start + marker.length;
  // The statement ends at the first `;` + newline that is outside a string literal.
  let i = bodyStart;
  let inStr = false;
  while (i < sql.length) {
    const c = sql[i];
    if (inStr) {
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === "'") inStr = false;
      i++;
      continue;
    }
    if (c === "'") {
      inStr = true;
      i++;
      continue;
    }
    if (c === ";" && (sql[i + 1] === "\n" || sql[i + 1] === "\r")) break;
    i++;
  }
  return parseTupleList(sql.slice(bodyStart, i));
}

function parseTupleList(body: string): Row[] {
  const rows: Row[] = [];
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /[\s,]/.test(body[i])) i++;
    if (body[i] !== "(") break;
    i++;
    const row: Row = [];
    while (i < body.length && body[i] !== ")") {
      while (i < body.length && /\s/.test(body[i])) i++;
      if (body[i] === "'") {
        i++;
        let s = "";
        while (i < body.length) {
          const c = body[i];
          if (c === "\\") {
            const esc = body[i + 1];
            if (esc === "n") s += "\n";
            else if (esc === "r") s += "\r";
            else if (esc === "t") s += "\t";
            else if (esc === "0") s += "\0";
            else s += esc;
            i += 2;
            continue;
          }
          if (c === "'") {
            i++;
            break;
          }
          s += c;
          i++;
        }
        row.push(s);
      } else {
        let tok = "";
        while (i < body.length && body[i] !== "," && body[i] !== ")") {
          tok += body[i];
          i++;
        }
        tok = tok.trim();
        if (tok.toUpperCase() === "NULL") row.push(null);
        else if (/^-?\d+(\.\d+)?$/.test(tok)) row.push(Number(tok));
        else row.push(tok);
      }
      while (i < body.length && /\s/.test(body[i])) i++;
      if (body[i] === ",") i++;
    }
    i++;
    rows.push(row);
  }
  return rows;
}

export function extractColumns(sql: string, table: string): string[] {
  const m = new RegExp(`CREATE TABLE \`${table}\` \\(([\\s\\S]*?)\\) ENGINE`, "m").exec(sql);
  if (!m) return [];
  const cols: string[] = [];
  for (const line of m[1].split("\n")) {
    const mm = line.match(/^\s*`([a-zA-Z0-9_]+)`\s/);
    if (mm) cols.push(mm[1]);
  }
  return cols;
}

export function rowToObj(cols: string[], row: Row): Obj {
  const o: Obj = {};
  cols.forEach((c, idx) => (o[c] = row[idx] ?? null));
  return o;
}

export function readTable(sql: string, table: string): Obj[] {
  const cols = extractColumns(sql, table);
  return extractInsertTuples(sql, table).map((r) => rowToObj(cols, r));
}

// The PHP app stored user text HTML-escaped; React escapes on render, so store plain text.
export function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function toDate(v: string | number | null): Date | null {
  if (!v) return null;
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? null : d;
}
