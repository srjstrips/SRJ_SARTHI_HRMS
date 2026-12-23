"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN, Chip, Empty, PageTitle, timeOf, type Tone } from "@/components/kit";

interface AttRecord { id: number; date: string; checkIn: string | null; checkOut: string | null; status: string; note: string | null }
interface LeaveRow { type: string; startDate: string; endDate: string; status: string }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const sameDay = (iso: string, key: string) => ymd(new Date(iso)) === key;
const hours = (a: string | null, b: string | null) => {
  if (!a || !b) return "—";
  const m = Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return `${Math.floor(m / 60)} h ${m % 60} m`;
};
const STATUS: Record<string, { label: string; tone: Tone }> = {
  present: { label: "Present", tone: "success" }, half_day: { label: "Half day", tone: "warning" },
  absent: { label: "Absent", tone: "danger" }, wfh: { label: "Work from home", tone: "info" }, holiday: { label: "Holiday", tone: "neutral" },
};

type Row = { key: string; date: Date; checkIn: string | null; checkOut: string | null; chip: { label: string; tone: Tone }; missed: boolean };

function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return <div className="text-[2.5rem] font-bold leading-tight tabular-nums sm:text-[4rem]" aria-live="off">{now ? now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "—"}</div>;
}

export default function AttendancePage() {
  const [today, setToday] = useState<AttRecord | null | undefined>(undefined);
  const [history, setHistory] = useState<AttRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(thisMonth);

  const loadToday = useCallback(async () => {
    try { setToday((await apiJson<AttRecord | null>("/attendance/today")) ?? null); } catch { setToday(null); }
  }, []);
  const loadHistory = useCallback(async () => {
    setLoaded(false);
    try { setHistory((await apiJson<AttRecord[]>(`/attendance/my?month=${month}`)) ?? []); } catch { setHistory([]); }
    setLoaded(true);
  }, [month]);

  useEffect(() => { loadToday(); apiJson<LeaveRow[]>("/leave/me").then(setLeaves).catch(() => setLeaves([])); }, [loadToday]);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  async function act(path: "check-in" | "check-out") {
    setBusy(true);
    try {
      const r = await apiJson<AttRecord>(`/attendance/${path}`, { method: "POST", body: JSON.stringify({}) });
      toast.success(path === "check-in" ? `Checked in at ${r?.checkIn ? timeOf(r.checkIn) : "now"}` : `Checked out at ${r?.checkOut ? timeOf(r.checkOut) : "now"}`);
      await Promise.all([loadToday(), loadHistory()]);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  const [y, m] = month.split("-").map(Number);
  const monthLabel = new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const prevLabel = new Date(y, m - 2, 1).toLocaleDateString("en-IN", { month: "long" });
  const nextLabel = new Date(y, m, 1).toLocaleDateString("en-IN", { month: "long" });
  const shift = (d: number) => { const t = new Date(y, m - 1 + d, 1); setMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`); };

  // Approved leave days inside this month, not later than today.
  const leaveDays = useMemo(() => {
    const out = new Map<string, string>();
    const first = new Date(y, m - 1, 1), last = new Date(y, m, 0), cap = now < last ? now : last;
    for (const l of leaves.filter((x) => x.status === "approved")) {
      for (let d = new Date(l.startDate); d <= new Date(l.endDate); d.setDate(d.getDate() + 1)) {
        if (d >= first && d <= cap) out.set(ymd(d), `${l.type.charAt(0).toUpperCase()}${l.type.slice(1)} leave`);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaves, month]);

  const todayKey = ymd(now);
  const rows: Row[] = useMemo(() => {
    const list: Row[] = history.map((r) => {
      const key = ymd(new Date(r.date));
      const missed = !!r.checkIn && !r.checkOut && key < todayKey;
      const s = STATUS[r.status] ?? { label: r.status.replace("_", " "), tone: "neutral" as Tone };
      return { key, date: new Date(r.date), checkIn: r.checkIn, checkOut: r.checkOut, chip: missed ? { label: "No check-out", tone: "danger" } : s, missed };
    });
    for (const [key, label] of leaveDays) {
      if (!list.some((r) => r.key === key)) list.push({ key, date: new Date(`${key}T00:00:00`), checkIn: null, checkOut: null, chip: { label, tone: "info" }, missed: false });
    }
    return list.sort((a, b) => b.key.localeCompare(a.key));
  }, [history, leaveDays, todayKey]);

  const present = rows.filter((r) => r.chip.label === "Present" || r.chip.label === "No check-out").length;
  const half = rows.filter((r) => r.chip.label === "Half day").length;
  const onLeave = leaveDays.size;
  const missed = rows.filter((r) => r.missed).length;

  const checkedIn = !!today?.checkIn;
  const checkedOut = !!today?.checkOut;
  const dateLine = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const stat = (label: string, value: number, red = false) => (
    <div className={`${CARD} px-5 py-[18px] ${red ? "border-2 border-[#FCA5A5]" : ""}`}>
      <div className={`text-[2.5rem] font-bold leading-tight ${red && value > 0 ? "text-[#B91C1C]" : ""}`}>{value}</div>
      <div className="text-[1.125rem] text-ink-muted">{label}</div>
    </div>
  );

  return (
    <div className="space-y-7">
      <PageTitle title="Attendance" subtitle="Check in when you arrive, check out when you leave." />

      <section className={`${CARD} flex flex-wrap items-center justify-between gap-6 p-6 sm:px-8`} aria-label="Today">
        <div>
          <div className="text-[1.125rem] text-ink-muted">{dateLine}</div>
          <LiveClock />
          {/* TODO(backend): shift chip ("Shift A · 6:00 AM – 2:00 PM") and "Inside plant area" location chip */}
          {checkedIn && <div className="mt-2 flex flex-wrap gap-2"><Chip tone="success">Checked in {timeOf(today!.checkIn!)}</Chip>{checkedOut && <Chip tone="neutral">Checked out {timeOf(today!.checkOut!)}</Chip>}</div>}
        </div>
        <div className="flex w-full max-w-[460px] flex-col gap-3 sm:flex-[0_1_460px]">
          <div className="grid grid-cols-2 gap-3.5">
            <button type="button" onClick={() => act("check-in")} disabled={busy || checkedIn || today === undefined}
              className={`${BTN} min-h-[96px] flex-col text-[1.5rem] sm:min-h-[120px] ${checkedIn ? "border-2 border-dashed border-line bg-[#F5F5F4] text-ink-muted" : "bg-success text-white hover:brightness-95"}`}>
              Check in
            </button>
            <button type="button" onClick={() => act("check-out")} disabled={busy || !checkedIn || checkedOut}
              className={`${BTN} min-h-[96px] flex-col text-[1.5rem] sm:min-h-[120px] ${checkedIn && !checkedOut ? "bg-[#292524] text-white hover:bg-black" : "border-2 border-dashed border-line bg-[#F5F5F4] text-ink-muted"}`}>
              Check out
            </button>
          </div>
          {!checkedIn && <p className="text-[1.125rem] text-ink-muted">Check out opens after you check in.</p>}
        </div>
      </section>

      {checkedIn && !checkedOut && (
        <section role="status" className={`${CARD} flex items-center gap-4 border-[#BBF7D0] bg-[#F0FDF4] px-6 py-5`}>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-[#DCFCE7] text-[#166534]" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
          </span>
          <div><div className="text-[1.5rem] font-bold">You are checked in</div><div className="text-[1.125rem] text-ink-secondary">Today at {timeOf(today!.checkIn!)}. Check out when you leave.</div></div>
        </section>
      )}

      <section>
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[1.5rem] font-bold">{monthLabel}</h2>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className={`${BTN} border-2 border-line bg-white text-ink-secondary hover:bg-surface`}>‹ {prevLabel}</button>
            <button type="button" onClick={() => shift(1)} disabled={month >= thisMonth} className={`${BTN} border-2 border-line bg-white text-ink-secondary hover:bg-surface`}>{nextLabel} ›</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stat("Days present", present)}{stat("Half day", half)}{stat("On leave", onLeave)}{stat("Missed check-out", missed, true)}
        </div>
      </section>

      <section className={`${CARD} px-2 py-2 sm:px-6`} aria-label="History">
        {!loaded ? <p className="p-6 text-ink-muted">Loading…</p> : rows.length === 0 ? <div className="p-4"><Empty title="No records for this month" hint="Your days will show here after you check in." /></div> : (
          <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[620px] text-[1.125rem]">
                <thead><tr className="text-left text-[1.125rem] text-ink-muted">{["Date", "Check in", "Check out", "Hours", "Status"].map((h) => <th key={h} scope="col" className="border-b border-divider px-4 py-3.5 font-bold">{h}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} className={r.missed ? "bg-[#FEF2F2]" : ""}>
                      <th scope="row" className="border-b border-divider px-4 py-3.5 text-left font-bold">{r.date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</th>
                      <td className="border-b border-divider px-4 py-3.5">{r.checkIn ? timeOf(r.checkIn) : "—"}</td>
                      <td className="border-b border-divider px-4 py-3.5">{r.checkOut ? timeOf(r.checkOut) : r.missed ? <b className="text-[#991B1B]">Missing</b> : "—"}</td>
                      <td className="border-b border-divider px-4 py-3.5">{hours(r.checkIn, r.checkOut)}</td>
                      <td className="border-b border-divider px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-3"><Chip tone={r.chip.tone}>{r.chip.label}</Chip>
                          {/* TODO(backend): "Ask to fix" request. Today only an HOD/HR can correct attendance. */}
                          {r.missed && <span className="text-[1.125rem] text-ink-muted">Ask your HOD to fix</span>}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-divider sm:hidden">
              {rows.map((r) => (
                <li key={r.key} className={`flex items-center justify-between gap-3 px-3 py-4 ${r.missed ? "rounded-[12px] bg-[#FEF2F2]" : ""}`}>
                  <div>
                    <div className="text-[1.125rem] font-bold">{r.date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</div>
                    <div className="text-[1.125rem] text-ink-muted">{r.checkIn ? `${timeOf(r.checkIn)} – ${r.checkOut ? timeOf(r.checkOut) : "no check-out"}` : "—"}{r.checkOut ? ` · ${hours(r.checkIn, r.checkOut)}` : ""}</div>
                    {r.missed && <div className="text-[1.125rem] text-ink-muted">Ask your HOD to fix</div>}
                  </div>
                  <Chip tone={r.chip.tone}>{r.chip.label}</Chip>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
