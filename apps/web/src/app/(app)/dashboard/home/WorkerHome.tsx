"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN_OUTLINE, Chip, Empty, PageTitle, dueInfo, firstName, greeting, todayLong } from "@/components/kit";

type Task = { id: number; title: string; status: string; dueDate: string | null; assignedBy?: { name: string } | null };
type Notice = { id: number; title: string; content: string };

const TILES = [
  { href: "/leave", label: "Apply for leave", bg: "bg-[#DBEAFE] text-[#1E40AF]", d: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4" },
  { href: "/complaints", label: "Raise a complaint", bg: "bg-[#FEE2E2] text-[#991B1B]", d: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v5M12 16v.5" },
  { href: "/kaizen", label: "Share a kaizen idea", bg: "bg-[#FEF3C7] text-[#92400E]", d: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" },
  { href: "/sops", label: "Read an SOP", bg: "bg-[#DCFCE7] text-[#166534]", d: "M5 3h11l3 3v15H5zM9 9h6M9 13h6M9 17h4" },
];

export default function WorkerHome({ data, name }: { data: any; name: string }) {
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

  return (
    <div className="space-y-7">
      {/* TODO(backend): show the worker's shift (e.g. "Shift A (6:00 AM – 2:00 PM)") */}
      <PageTitle title={`${greeting()}, ${firstName(name) || "there"}`} subtitle={todayLong()} />

      <section>
        <h2 className="mb-3.5 text-[1.25rem] font-bold">What do you want to do?</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {TILES.map((t) => (
            <Link key={t.href} href={t.href} className={`${CARD} flex flex-col gap-3.5 p-5 hover:bg-surface sm:p-[22px]`}>
              <span className={`grid h-[44px] w-[52px] place-items-center rounded-[14px] ${t.bg}`}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.d} /></svg>
              </span>
              <span className="text-base font-bold sm:text-base">{t.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <section className={`${CARD} min-w-0 flex-[3_1_440px] p-6 sm:px-7`}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-[1.25rem] font-bold">My tasks for today</h2>
            <Link href="/tasks" className="text-base font-bold text-brand-600 underline">See all tasks</Link>
          </div>
          {tasks === null ? <p className="py-6 text-ink-muted">Loading tasks…</p>
            : open.length === 0 ? <Empty title="No tasks right now" hint="New tasks from your HOD will show here." />
            : open.map((t, i) => {
                const due = dueInfo(t.dueDate);
                return (
                  <div key={t.id} className={`flex flex-wrap items-center gap-4 py-[18px] ${i < open.length - 1 ? "border-b border-divider" : ""}`}>
                    <div className="min-w-0 flex-[1_1_220px]">
                      <div className="text-base font-bold">{t.title}</div>
                      <div className="mt-1 text-base text-ink-muted">{[t.assignedBy?.name && `Given by ${t.assignedBy.name}`, due?.label].filter(Boolean).join(" · ") || "—"}</div>
                    </div>
                    {t.status === "in_progress" ? <Chip tone="info">In progress</Chip> : due && due.tone !== "neutral" ? <Chip tone={due.tone}>{due.label}</Chip> : <Chip>Not started</Chip>}
                    <button type="button" onClick={() => moveTask(t)} disabled={acting === t.id} className={`${BTN_OUTLINE} min-h-[44px]`}>
                      {t.status === "pending" ? "Start" : "Mark done"}
                    </button>
                  </div>
                );
              })}
        </section>

        <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-6">
          <section className={`${CARD} p-6 sm:px-7`}>
            <h2 className="mb-4 text-[1.25rem] font-bold">Leave left this year</h2>
            {bal ? (
              <div className="grid grid-cols-3 gap-3 text-center">
                {[["Casual", bal.casual], ["Sick", bal.sick], ["Earned", bal.earned]].map(([l, v]) => (
                  <div key={l as string} className="rounded-[12px] bg-background px-1.5 py-3.5">
                    <div className="text-[1.75rem] font-bold">{Math.round(Number(v))}</div>
                    <div className="text-base text-ink-muted">{l}</div>
                  </div>
                ))}
              </div>
            ) : <Empty title="No leave balance yet" hint="HR will set it up for this year." />}
          </section>

          <section className={`${CARD} p-6 sm:px-7`}>
            <h2 className="mb-3 text-[1.25rem] font-bold">Latest notice</h2>
            {notice === undefined ? <p className="text-ink-muted">Loading…</p>
              : notice === null ? <p className="text-base text-ink-muted">No notices right now.</p>
              : (<>
                  <p className="text-base font-bold">{notice.title}</p>
                  <p className="mb-3.5 mt-1.5 line-clamp-3 text-base leading-relaxed text-ink-muted">{notice.content}</p>
                </>)}
            <Link href="/notices" className="text-base font-bold text-brand-600 underline">Read all notices</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
