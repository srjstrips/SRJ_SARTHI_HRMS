"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN_OUTLINE, BTN_PRIMARY, Chip, PageTitle, todayLong } from "@/components/kit";

type TeamRow = { id: number; name: string; department?: { name: string } | null; attendance: { checkIn: string | null; status: string } | null };
type Dept = { name: string; staff: number; present: number };

function BigStat({ label, value, tone, href, cta }: { label: string; value: number; tone: string; href: string; cta: string }) {
  return (
    <Link href={href} className={`${CARD} flex flex-col gap-1 px-6 py-[22px] hover:bg-surface`}>
      <span className="text-[1.125rem] text-ink-muted">{label}</span>
      <span className={`text-[2.75rem] font-bold leading-tight ${tone}`}>{value}</span>
      <span className="text-[1.125rem] font-bold text-brand-600">{cta} →</span>
    </Link>
  );
}

export default function HrHome({ data, pendingSignups }: { data: any; pendingSignups: React.ReactNode }) {
  const [rows, setRows] = useState<TeamRow[] | null>(null);
  const [sops, setSops] = useState<number | null>(null);

  useEffect(() => {
    apiJson<TeamRow[]>("/attendance/team").then(setRows).catch(() => setRows([]));
    apiJson<unknown[]>("/sops?status=reviewed").then((l) => setSops(l.length)).catch(() => setSops(null));
  }, []);

  const depts: Dept[] = useMemo(() => {
    const m = new Map<string, Dept>();
    for (const r of rows ?? []) {
      const k = r.department?.name ?? "No department";
      const d = m.get(k) ?? { name: k, staff: 0, present: 0 };
      d.staff += 1;
      if (r.attendance?.checkIn || r.attendance?.status === "present") d.present += 1;
      m.set(k, d);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  function status(d: Dept) {
    const p = d.staff ? d.present / d.staff : 1;
    return p >= 0.9 ? { tone: "success" as const, label: "Good" } : p >= 0.7 ? { tone: "warning" as const, label: "Check" } : { tone: "danger" as const, label: "Low" };
  }

  function download() {
    // Opens in Excel. Plain CSV, built from the table above.
    const csv = ["Department,Staff,Present,Not in", ...depts.map((d) => `"${d.name.replace(/"/g, '""')}",${d.staff},${d.present},${d.staff - d.present}`)].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success("Attendance file downloaded");
  }

  // Show a card only when its count is above 0; if all are 0 show one "All clear" strip.
  const attention = [
    { label: "Pending sign-ups", value: data.pendingSignups ?? 0, href: "/signups/pending", cta: "Review sign-ups" },
    { label: "Leave requests waiting", value: data.openLeaves ?? 0, href: "/leave", cta: "Open leave requests" },
    { label: "Open complaints", value: data.openComplaints ?? 0, href: "/complaints", cta: "Read complaints" },
  ].filter((a) => a.value > 0);

  return (
    <div className="space-y-7">
      <PageTitle title="HR overview" subtitle={`${todayLong()} · all departments`}>
        <div className="flex flex-wrap gap-3">
          <Link href="/notices" className={BTN_OUTLINE}>Post notice</Link>
          {/* No single "add employee" form exists yet: employees come from sign-ups or the bulk import on this page. */}
          <Link href="/employees" className={BTN_PRIMARY}>Add employees</Link>
        </div>
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-3">
        <BigStat label="Active employees" value={data.totalEmployees ?? 0} tone="text-ink" href="/employees" cta="Open employee list" />
        <BigStat label="Tasks not started" value={data.tasks?.pending ?? 0} tone="text-[#A16207]" href="/tasks" cta="See pending tasks" />
        <BigStat label="Tasks in progress" value={data.tasks?.in_progress ?? 0} tone="text-[#1D4ED8]" href="/tasks" cta="See running tasks" />
      </div>

      {attention.length === 0 ? (
        <section className={`${CARD} flex flex-wrap items-center gap-4 border-[#BBF7D0] bg-[#F0FDF4] px-6 py-[18px]`}>
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[#DCFCE7] text-[#166534]" aria-hidden>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
          </span>
          <div className="flex-[1_1_300px] text-[1.125rem]"><b>All clear:</b> no pending sign-ups, no leave requests waiting and no open complaints.</div>
          <span className="text-[1.125rem] text-[#166534]">Kaizen ideas this month: {data.kaizenThisMonth ?? 0}</span>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          {attention.map((a) => <BigStat key={a.label} label={a.label} value={a.value} tone="text-[#B91C1C]" href={a.href} cta={a.cta} />)}
        </div>
      )}

      {pendingSignups}

      <section className={`${CARD} px-6 pb-3 pt-6 sm:px-7`} aria-label="Attendance today by department">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[1.5rem] font-bold">Attendance today by department</h2>
          <button type="button" onClick={download} disabled={depts.length === 0} className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] border-2 border-line bg-white px-5 text-[1.125rem] font-bold text-ink-secondary hover:bg-surface disabled:opacity-50">
            Download Excel
          </button>
        </div>
        {rows === null ? <p className="py-6 text-ink-muted">Loading…</p> : depts.length === 0 ? <p className="py-6 text-[1.125rem] text-ink-muted">No attendance data for today yet.</p> : (
          <>
            {/* Table on desktop, cards on phone */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] text-[1.125rem]">
                <thead>
                  <tr className="text-left text-[1.125rem] text-ink-muted">
                    {["Department", "Staff", "Present", "Not in", "Status"].map((h) => <th key={h} scope="col" className="border-b border-divider px-4 py-3.5 font-bold">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {depts.map((d) => { const s = status(d); return (
                    <tr key={d.name}>
                      <th scope="row" className="border-b border-divider px-4 py-3.5 text-left font-bold">{d.name}</th>
                      <td className="border-b border-divider px-4 py-3.5">{d.staff}</td>
                      <td className="border-b border-divider px-4 py-3.5">{d.present}</td>
                      <td className="border-b border-divider px-4 py-3.5">{d.staff - d.present}</td>
                      <td className="border-b border-divider px-4 py-3.5"><Chip tone={s.tone}>{s.label}</Chip></td>
                    </tr>); })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-divider sm:hidden">
              {depts.map((d) => { const s = status(d); return (
                <li key={d.name} className="flex items-center justify-between gap-3 py-4">
                  <div><div className="text-[1.125rem] font-bold">{d.name}</div><div className="text-[1.125rem] text-ink-muted">{d.present} of {d.staff} present</div></div>
                  <Chip tone={s.tone}>{s.label}</Chip>
                </li>); })}
            </ul>
          </>
        )}
        {/* Status thresholds: Good ≥ 90% present, Check ≥ 70%, otherwise Low. */}
      </section>

      {sops !== null && (
        <section className={`${CARD} p-6 sm:px-7`} aria-label="SOPs waiting">
          <h2 className="mb-3.5 text-[1.5rem] font-bold">SOPs waiting for director sign-off</h2>
          <div className="flex flex-wrap items-center gap-4">
            <span className={`text-[2.75rem] font-bold ${sops > 0 ? "text-[#A16207]" : "text-[#15803D]"}`}>{sops}</span>
            <span className="flex-[1_1_280px] text-[1.125rem] text-ink-secondary">{sops > 0 ? "These SOPs were reviewed by the HOD and need the director." : "Nothing is waiting right now."}</span>
            <Link href="/sops" className={BTN_OUTLINE}>Review SOPs</Link>
          </div>
        </section>
      )}
    </div>
  );
}
