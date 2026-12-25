"use client";
import { useEffect, useMemo, useState } from "react";
import { daysBetween } from "@sarthi/shared";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN, BTN_PRIMARY, BTN_GREEN, BTN_DANGER_OUTLINE, Chip, Empty, PageTitle, INPUT, FIELD_LABEL, type Tone } from "@/components/kit";

const LEAVE_COLORS: Record<string, string> = {
  casual: "bg-blue-100 text-blue-800 border-blue-200",
  sick: "bg-red-100 text-red-800 border-red-200",
  earned: "bg-green-100 text-green-800 border-green-200",
  unpaid: "bg-gray-100 text-gray-700 border-gray-200",
};

function CalendarView({ leaves }: { leaves: LeaveApp[] }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthLeaves = leaves.filter((l) => {
    const start = new Date(l.startDate);
    const end = new Date(l.endDate);
    return start <= new Date(year, month + 1, 0) && end >= new Date(year, month, 1);
  });

  function getLeavesForDay(day: number): LeaveApp[] {
    const date = new Date(year, month, day);
    return monthLeaves.filter((l) => {
      const start = new Date(l.startDate); start.setHours(0,0,0,0);
      const end = new Date(l.endDate); end.setHours(23,59,59,999);
      return date >= start && date <= end;
    });
  }

  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

  return (
    <div className="rounded-[16px] border border-line bg-white p-4">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <button onClick={() => { if (month === 0) { setMonth(11); setYear(y => y-1); } else setMonth(m => m-1); }} className="rounded-lg p-2 hover:bg-surface text-ink-secondary text-[1.25rem] min-h-[44px] min-w-[48px]" aria-label="Previous month">‹</button>
        <span className="font-display text-base font-bold text-ink">{MONTHS[month]} {year}</span>
        <button onClick={() => { if (month === 11) { setMonth(0); setYear(y => y+1); } else setMonth(m => m+1); }} className="rounded-lg p-2 hover:bg-surface text-ink-secondary text-[1.25rem] min-h-[44px] min-w-[48px]" aria-label="Next month">›</button>
      </div>

      {/* Day headers */}
      <div className="mb-1 grid grid-cols-7 gap-1">
        {DAYS.map((d) => <div key={d} className="text-center text-base font-bold text-ink-muted py-1">{d}</div>)}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: firstDay }).map((_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
          const dayLeaves = getLeavesForDay(day);
          return (
            <div key={day} className={`min-h-[60px] rounded-lg p-1 border ${isToday ? "border-brand bg-brand-light" : "border-line"}`}>
              <div className={`text-base font-bold mb-1 ${isToday ? "text-brand-600" : "text-ink-muted"}`}>{day}</div>
              {dayLeaves.slice(0,2).map((l) => (
                <div key={l.id} className={`text-base rounded px-1 py-0.5 mb-0.5 border truncate ${LEAVE_COLORS[l.type] ?? "bg-gray-100"}`}>
                  {l.user?.name ?? "Me"} · {l.type}
                </div>
              ))}
              {dayLeaves.length > 2 && <div className="text-base text-ink-muted">+{dayLeaves.length - 2} more</div>}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap gap-3">
        {Object.entries(LEAVE_COLORS).map(([type, cls]) => (
          <div key={type} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded border ${cls}`} />
            <span className="text-base text-ink-muted capitalize">{type}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

type Balance = { casual: string; sick: string; earned: string; year: number };
type LeaveType = "casual" | "sick" | "earned" | "unpaid";
type LeaveApp = {
  id: number; type: LeaveType;
  startDate: string; endDate: string; days: string; reason: string;
  status: "pending" | "hod_approved" | "hod_rejected" | "approved" | "rejected" | "cancelled";
  hodRemark?: string | null; hrRemark?: string | null; createdAt?: string;
  user?: { id: number; name: string };
  /** From /leave/pending: which step this person may take. */
  canLevel1?: boolean; canLevel2?: boolean;
};

const TYPES: { value: LeaveType; label: string; hint: string }[] = [
  { value: "casual", label: "Casual", hint: "for personal work" },
  { value: "sick", label: "Sick", hint: "when you are unwell" },
  { value: "earned", label: "Earned", hint: "plan ahead" },
  { value: "unpaid", label: "Unpaid", hint: "no balance used" },
];
const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const dShort = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const dLong = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

function statusChip(s: LeaveApp["status"]): { label: string; tone: Tone } {
  switch (s) {
    case "pending": return { label: "Waiting for HOD", tone: "warning" };
    case "hod_approved": return { label: "Waiting for HR", tone: "warning" };
    case "approved": return { label: "Approved", tone: "success" };
    case "rejected": case "hod_rejected": return { label: "Rejected", tone: "danger" };
    default: return { label: "Cancelled", tone: "neutral" };
  }
}

/** 3-step progress: Sent -> HOD said yes -> HR final approval. */
function Steps({ a }: { a: LeaveApp }) {
  const hodDone = a.status === "hod_approved" || a.status === "approved" || a.status === "rejected";
  const steps: { text: string; state: "done" | "wait" | "stop" | "todo" }[] = [
    { text: `Sent${a.createdAt ? ` on ${dShort(a.createdAt)}` : ""}`, state: "done" },
    a.status === "hod_rejected" ? { text: `HOD said no${a.hodRemark ? `: “${a.hodRemark}”` : ""}`, state: "stop" }
      : { text: hodDone ? "HOD said yes" : "HOD approval", state: hodDone ? "done" : a.status === "pending" ? "wait" : "todo" },
    a.status === "approved" ? { text: "HR approved", state: "done" }
      : a.status === "rejected" ? { text: `HR said no${a.hrRemark ? `: “${a.hrRemark}”` : ""}`, state: "stop" }
      : { text: "HR final approval", state: a.status === "hod_approved" ? "wait" : "todo" },
  ];
  if (a.status === "cancelled") return null;
  return (
    <ol className="mt-3 space-y-2" aria-label="Request progress">
      {steps.map((s, i) => (
        <li key={i} className="flex items-center gap-3 text-base">
          <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${
            s.state === "done" ? "border-success bg-success text-white" : s.state === "wait" ? "border-[#B45309] bg-[#FEF3C7]" : s.state === "stop" ? "border-danger bg-danger text-white" : "border-line bg-white"}`}>
            {s.state === "done" && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
            {s.state === "stop" && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>}
          </span>
          <span className={s.state === "todo" ? "text-ink-muted" : s.state === "wait" ? "font-bold" : ""}>{s.text}{s.state === "wait" ? " (waiting)" : ""}</span>
        </li>
      ))}
    </ol>
  );
}

export default function LeavePage() {
  const [role, setRole] = useState<string | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [mine, setMine] = useState<LeaveApp[] | null>(null);
  const [hodQueue, setHodQueue] = useState<LeaveApp[]>([]);
  const [hrQueue, setHrQueue] = useState<LeaveApp[]>([]);
  const [showForm, setShowForm] = useState(false); // phone: form opens from the big button
  const [view, setView] = useState<"list" | "calendar">("list");

  async function load() {
    const [b, m] = await Promise.all([apiJson<Balance>("/leave/balance"), apiJson<LeaveApp[]>("/leave/me")]);
    setBalance(b); setMine(m);
    // Anyone can be a leave approver (Super admin sets them), so always ask; the list holds only what this person may approve.
    apiJson<LeaveApp[]>("/leave/pending")
      .then((q) => {
        setHodQueue(q.filter((l) => l.status === "pending" && l.canLevel1));
        setHrQueue(q.filter((l) => l.status === "hod_approved" && l.canLevel2));
      })
      .catch((e) => toast.error(e.message));
  }
  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => toast.error(e.message)); }, []);

  async function decide(id: number, who: "hod" | "hr", decision: "approve" | "reject") {
    const remark = decision === "reject" ? prompt("Why are you rejecting? (a few words)") ?? "" : undefined;
    if (decision === "reject" && remark === "") return;
    try {
      await apiJson(`/leave/${id}/${who}-decide`, { method: "POST", body: JSON.stringify({ decision, remark }) });
      toast.success(decision === "approve" ? "Leave approved" : "Leave rejected");
      await load();
    } catch (e) { toast.error((e as Error).message); }
  }
  async function cancel(id: number) {
    if (!confirm("Cancel this request?")) return;
    try { await apiJson(`/leave/${id}/cancel`, { method: "POST" }); toast.success("Request cancelled"); await load(); } catch (e) { toast.error((e as Error).message); }
  }

  const total = balance ? Math.round(Number(balance.casual) + Number(balance.sick) + Number(balance.earned)) : null;

  return (
    <div className="space-y-7">
      <PageTitle title="Leave" subtitle={total !== null ? `You have ${total} days of leave left this year.` : "Apply and track your leave requests"}>
        <div className="flex gap-1 rounded-[12px] border-2 border-line bg-[#F5F5F4] p-1" role="group" aria-label="View">
          {(["list", "calendar"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={`min-h-[44px] rounded-[9px] px-4 text-base font-bold ${view === v ? "bg-white text-brand-600 shadow-sm" : "text-ink-secondary"}`}>{v === "list" ? "List" : "Calendar"}</button>
          ))}
        </div>
      </PageTitle>

      {balance && (
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {TYPES.slice(0, 3).map((t) => (
            <div key={t.value} className={`${CARD} flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5`}>
              <span className="text-[2rem] font-bold leading-none sm:text-[2rem]">{Math.round(Number(balance[t.value as "casual" | "sick" | "earned"]))}</span>
              <span className="text-base font-bold sm:text-base">{t.label}<span className="hidden font-normal text-ink-muted sm:block">{t.hint}</span></span>
            </div>
          ))}
        </div>
      )}

      {view === "calendar" ? (
        <CalendarView leaves={[...(mine ?? []), ...hodQueue, ...hrQueue]} />
      ) : (
        <>
          <button type="button" onClick={() => setShowForm((s) => !s)} className={`${BTN_PRIMARY} min-h-[44px] w-full lg:hidden`}>
            {showForm ? "Close the form" : "+ Apply for leave"}
          </button>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className={showForm ? "block" : "hidden lg:block"}>
              <ApplyForm balance={balance} onDone={() => { setShowForm(false); load(); }} />
            </div>

            <section aria-label="My requests" className={`${CARD} p-5 sm:p-6`}>
              <h2 className="mb-4 text-[1.25rem] font-bold">My requests</h2>
              {mine === null ? <p className="text-ink-muted">Loading…</p> : mine.length === 0 ? <Empty title="No leave requests yet" hint="Fill the form to send your first request to your HOD." /> : (
                <div className="space-y-4">
                  {mine.map((a) => {
                    const c = statusChip(a.status);
                    const days = Number(a.days);
                    return (
                      <div key={a.id} className={`rounded-[12px] border border-line bg-[#FBF8F3] p-5`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <b className="text-base">{cap(a.type)} · {days} day{days === 1 ? "" : "s"}</b>
                          <Chip tone={c.tone}>{c.label}</Chip>
                        </div>
                        <div className="mt-1 text-base text-ink-muted">{dLong(a.startDate)}{a.startDate.slice(0, 10) !== a.endDate.slice(0, 10) ? ` – ${dLong(a.endDate)}` : ""}</div>
                        <Steps a={a} />
                        {["pending", "hod_approved"].includes(a.status) && (
                          <button type="button" onClick={() => cancel(a.id)} className="mt-3 min-h-[44px] text-base font-bold text-ink-secondary underline">Cancel this request</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {(role === "hod" || role === "super_admin" || hodQueue.length > 0) && <Queue title="Waiting for your approval (first step)" items={hodQueue} who="hod" onDecide={decide} />}
          {(role === "hr" || role === "director" || role === "super_admin" || hrQueue.length > 0) && <Queue title="Waiting for your final approval" items={hrQueue} who="hr" onDecide={decide} />}
        </>
      )}
    </div>
  );
}

function Queue({ title, items, who, onDecide }: { title: string; items: LeaveApp[]; who: "hod" | "hr"; onDecide: (id: number, who: "hod" | "hr", d: "approve" | "reject") => void }) {
  return (
    <section className={`${CARD} p-6`} aria-label={title}>
      <h2 className="mb-1 text-[1.25rem] font-bold">{title} <span className="ml-1 inline-block rounded-full bg-brand px-3 py-0.5 align-middle text-base text-white">{items.length}</span></h2>
      {items.length === 0 ? <div className="mt-3"><Empty title="Nothing waiting" /></div> : items.map((a) => (
        <div key={a.id} className="flex flex-wrap items-center gap-4 border-b border-divider py-5 last:border-0">
          <div className="min-w-0 flex-[1_1_260px]">
            <div className="text-base font-bold">{a.user?.name ?? "—"} · {cap(a.type)} leave, {Number(a.days)} day{Number(a.days) === 1 ? "" : "s"}</div>
            <div className="mt-1 text-base text-ink-muted">{dLong(a.startDate)} – {dLong(a.endDate)} · “{a.reason}”</div>
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => onDecide(a.id, who, "reject")} className={BTN_DANGER_OUTLINE}>Reject</button>
            <button type="button" onClick={() => onDecide(a.id, who, "approve")} className={`${BTN_GREEN} px-7`}>Approve</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function ApplyForm({ balance, onDone }: { balance: Balance | null; onDone: () => void }) {
  const [type, setType] = useState<LeaveType>("casual");
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const days = startDate && endDate && endDate >= startDate ? daysBetween(startDate, endDate) : 0;
  const have = type === "unpaid" || !balance ? null : Number(balance[type]);
  const left = have === null ? null : have - days;

  const summary = useMemo(() => {
    if (!startDate || !endDate) return null;
    if (endDate < startDate) return { ok: false, text: "The last day must be the same as or after the first day." };
    if (left !== null && left < 0) return { ok: false, text: `= ${days} day${days === 1 ? "" : "s"}. You only have ${have} ${type} leave${have === 1 ? "" : "s"}.` };
    return { ok: true, text: `= ${days} day${days === 1 ? "" : "s"}.${left !== null ? ` You will still have ${left} ${type} leave${left === 1 ? "" : "s"}.` : ""}` };
  }, [startDate, endDate, left, days, have, type]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!startDate || !endDate) return setErr("Please choose the first and last day.");
    // The server needs a reason of at least 3 characters.
    if (reason.trim().length < 3) return setErr("Please write a few words as the reason.");
    if (summary && !summary.ok) return setErr(summary.text.replace(/^= \d+ days?\. /, ""));
    setBusy(true);
    try {
      await apiJson("/leave/apply", { method: "POST", body: JSON.stringify({ type, startDate, endDate, reason: reason.trim() }) });
      toast.success("Leave request sent to your HOD");
      setStart(""); setEnd(""); setReason("");
      onDone();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-6 p-6 sm:p-7`} noValidate>
      <h2 className="text-[1.25rem] font-bold">Apply for leave</h2>

      <fieldset>
        <legend className={`${FIELD_LABEL} mb-3`}>1. Which leave?</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TYPES.map((t) => (
            <label key={t.value} className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-[12px] border-2 px-3.5 text-base font-bold ${type === t.value ? "border-brand bg-brand-light text-brand-600" : "border-line bg-white"}`}>
              <input type="radio" name="leaveType" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} className="h-5 w-5 accent-[#C2410C]" />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <div className={`${FIELD_LABEL} mb-3`}>2. Which days?</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-base font-bold">From
            <input type="date" value={startDate} onChange={(e) => { setStart(e.target.value); if (!endDate || endDate < e.target.value) setEnd(e.target.value); }} className={`${INPUT} mt-1.5 font-normal`} />
          </label>
          <label className="block text-base font-bold">To
            <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEnd(e.target.value)} className={`${INPUT} mt-1.5 font-normal`} />
          </label>
        </div>
        {summary && <p role="status" className={`mt-3 text-base font-bold ${summary.ok ? "text-[#166534]" : "text-[#B91C1C]"}`}>{summary.text}</p>}
      </div>

      <label className="block">
        <span className={FIELD_LABEL}>3. Reason <span className="font-normal text-ink-muted">(a few words are enough)</span></span>
        <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`${INPUT} mt-2 h-auto py-3`} />
      </label>

      {err && <p role="alert" className="rounded-[12px] border-2 border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-base font-bold text-[#991B1B]">{err}</p>}
      <button type="submit" disabled={busy} className={`${BTN_PRIMARY} min-h-[44px] w-full text-base sm:w-auto sm:px-8`}>{busy ? "Sending…" : "Send to my HOD"}</button>
    </form>
  );
}
