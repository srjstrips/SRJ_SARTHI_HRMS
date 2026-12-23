"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN_GREEN, BTN_OUTLINE, Chip, Empty, PageTitle, dueInfo, firstName, greeting, timeOf, todayLong } from "@/components/kit";

type Att = { checkIn: string | null; checkOut: string | null } | null;
type Task = { id: number; title: string; status: string; dueDate: string | null; assignedBy?: { name: string } | null };
type Notice = { id: number; title: string; content: string };

const TILES = [
  { href: "/leave", label: "Apply for leave", bg: "bg-[#DBEAFE] text-[#1E40AF]", d: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4" },
  { href: "/complaints", label: "Raise a complaint", bg: "bg-[#FEE2E2] text-[#991B1B]", d: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v5M12 16v.5" },
  { href: "/kaizen", label: "Share a kaizen idea", bg: "bg-[#FEF3C7] text-[#92400E]", d: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" },
  { href: "/sops", label: "Read an SOP", bg: "bg-[#DCFCE7] text-[#166534]", d: "M5 3h11l3 3v15H5zM9 9h6M9 13h6M9 17h4" },
];

/** Attendance card shared with the HOD home (compact = just the "checked in" chip). */
export function useAttendanceToday() {
  const [att, setAtt] = useState<Att | undefined>(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  useEffect(() => { apiJson<Att>("/attendance/today").then((a) => setAtt(a ?? null)).catch(() => setAtt(null)); }, []);
  async function checkIn() {
    setBusy(true);
    try {
      const a = await apiJson<Att>("/attendance/check-in", { method: "POST", body: JSON.stringify({}) });
      setAtt(a);
      toast.success(`Checked in at ${a?.checkIn ? timeOf(a.checkIn) : "now"}`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return { att, busy, checkIn };
}

export default function WorkerHome({ data, name }: { data: any; name: string }) {
  const { att, busy, checkIn } = useAttendanceToday();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [notice, setNotice] = useState<Notice | null | undefined>(undefined);
  const [acting, setActing] = useState<number | null>(null);

  useEffect(() => {
    apiJson<Task[]>("/tasks?scope=mine").then(setTasks).catch(() => setTasks([]));
    apiJson<Notice[]>("/notices").then((n) => setNotice(n?.[0] ?? null)).catch(() => setNotice(null));
  }, []);

  const open = (tasks ?? []).filter((t) => t.status === "pending" || t.status === "in_progress").slice(0, 5);

  const moveTask = useCallback(async (t: Task) => {
    const next = t.status === "pending" ? "in_progress" : "completed";
    setActing(t.id);
    try {
      await apiJson(`/tasks/${t.id}/status`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      setTasks((list) => (list ?? []).map((x) => (x.id === t.id ? { ...x, status: next } : x)));
      toast.success(next === "completed" ? "Task marked as done" : "Task started");
    } catch (e) { toast.error((e as Error).message); } finally { setActing(null); }
  }, []);

  const bal = data.leaveBalance;
  const checkedIn = att?.checkIn;

  return (
    <div className="space-y-7">
      {/* TODO(backend): show the worker's shift (e.g. "Shift A (6:00 AM – 2:00 PM)") */}
      <PageTitle title={`${greeting()}, ${firstName(name) || "there"}`} subtitle={todayLong()} />

      <section className={`${CARD} flex flex-wrap items-center justify-between gap-6 border-2 border-[#FED7AA] bg-[#FFF8F1] p-6 sm:px-8`} aria-label="Attendance">
        <div className="flex items-center gap-5">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-[16px] bg-[#FFEDD5] text-brand">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2" /></svg>
          </div>
          <div>
            {att === undefined ? <h2 className="text-[1.5rem] font-bold">Checking today…</h2>
              : !checkedIn ? (<><h2 className="text-[1.625rem] font-bold">You have not checked in yet</h2><p className="mt-1 text-[1.125rem] text-ink-muted">Tap the green button when you reach the plant.</p></>)
              : att?.checkOut ? (<><h2 className="text-[1.625rem] font-bold">You checked out at {timeOf(att.checkOut)}</h2><p className="mt-1 text-[1.125rem] text-ink-muted">Checked in at {timeOf(checkedIn)}. See you tomorrow.</p></>)
              : (<><h2 className="text-[1.625rem] font-bold">You checked in at {timeOf(checkedIn)}</h2><p className="mt-1 text-[1.125rem] text-ink-muted">Check out from the Attendance page when you leave.</p></>)}
          </div>
        </div>
        {att !== undefined && !checkedIn && (
          <button type="button" onClick={checkIn} disabled={busy} className={`${BTN_GREEN} min-h-[64px] px-9 text-[1.375rem]`}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12l5 5 9-10" /></svg>
            {busy ? "Checking in…" : "Check in now"}
          </button>
        )}
        {att !== undefined && !!checkedIn && !att?.checkOut && <Link href="/attendance" className={BTN_OUTLINE}>Go to attendance</Link>}
        {/* TODO(backend): "Location: inside plant gate" needs geofence check-in */}
      </section>

      <section>
        <h2 className="mb-3.5 text-[1.375rem] font-bold">What do you want to do?</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {TILES.map((t) => (
            <Link key={t.href} href={t.href} className={`${CARD} flex flex-col gap-3.5 p-5 hover:bg-surface sm:p-[22px]`}>
              <span className={`grid h-[52px] w-[52px] place-items-center rounded-[14px] ${t.bg}`}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.d} /></svg>
              </span>
              <span className="text-[1.125rem] font-bold sm:text-[1.25rem]">{t.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <section className={`${CARD} min-w-0 flex-[3_1_440px] p-6 sm:px-7`}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-[1.375rem] font-bold">My tasks for today</h2>
            <Link href="/tasks" className="text-[1.125rem] font-bold text-brand-600 underline">See all tasks</Link>
          </div>
          {tasks === null ? <p className="py-6 text-ink-muted">Loading tasks…</p>
            : open.length === 0 ? <Empty title="No tasks right now" hint="New tasks from your HOD will show here." />
            : open.map((t, i) => {
                const due = dueInfo(t.dueDate);
                return (
                  <div key={t.id} className={`flex flex-wrap items-center gap-4 py-[18px] ${i < open.length - 1 ? "border-b border-divider" : ""}`}>
                    <div className="min-w-0 flex-[1_1_220px]">
                      <div className="text-[1.1875rem] font-bold">{t.title}</div>
                      <div className="mt-1 text-[1rem] text-ink-muted">{[t.assignedBy?.name && `Given by ${t.assignedBy.name}`, due?.label].filter(Boolean).join(" · ") || "—"}</div>
                    </div>
                    {t.status === "in_progress" ? <Chip tone="info">In progress</Chip> : due && due.tone !== "neutral" ? <Chip tone={due.tone}>{due.label}</Chip> : <Chip>Not started</Chip>}
                    <button type="button" onClick={() => moveTask(t)} disabled={acting === t.id} className={`${BTN_OUTLINE} min-h-[48px]`}>
                      {t.status === "pending" ? "Start" : "Mark done"}
                    </button>
                  </div>
                );
              })}
        </section>

        <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-6">
          <section className={`${CARD} p-6 sm:px-7`}>
            <h2 className="mb-4 text-[1.375rem] font-bold">Leave left this year</h2>
            {bal ? (
              <div className="grid grid-cols-3 gap-3 text-center">
                {[["Casual", bal.casual], ["Sick", bal.sick], ["Earned", bal.earned]].map(([l, v]) => (
                  <div key={l as string} className="rounded-[12px] bg-background px-1.5 py-3.5">
                    <div className="text-[2.125rem] font-bold">{Math.round(Number(v))}</div>
                    <div className="text-[1rem] text-ink-muted">{l}</div>
                  </div>
                ))}
              </div>
            ) : <Empty title="No leave balance yet" hint="HR will set it up for this year." />}
          </section>

          <section className={`${CARD} p-6 sm:px-7`}>
            <h2 className="mb-3 text-[1.375rem] font-bold">Latest notice</h2>
            {notice === undefined ? <p className="text-ink-muted">Loading…</p>
              : notice === null ? <p className="text-[1.0625rem] text-ink-muted">No notices right now.</p>
              : (<>
                  <p className="text-[1.1875rem] font-bold">{notice.title}</p>
                  <p className="mb-3.5 mt-1.5 line-clamp-3 text-[1.0625rem] leading-relaxed text-ink-muted">{notice.content}</p>
                </>)}
            <Link href="/notices" className="text-[1.125rem] font-bold text-brand-600 underline">Read all notices</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
