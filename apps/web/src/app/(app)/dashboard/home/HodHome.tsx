"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN_GREEN, BTN_OUTLINE, BTN_PRIMARY, BTN_DANGER_OUTLINE, Chip, Empty, PageTitle, firstName, greeting, timeOf, todayLong } from "@/components/kit";
import { useAttendanceToday } from "./WorkerHome";

type Leave = {
  id: number; type: string; startDate: string; endDate: string; reason: string | null; days?: number;
  user: { id: number; name: string };
};

const initials = (n: string) => n.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const typeLabel = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)} leave`;

function Stat({ label, value, tone, href, hint }: { label: string; value: number; tone: string; href?: string; hint?: string }) {
  const body = (
    <>
      <div className="text-[1.0625rem] text-ink-muted">{label}</div>
      <div className={`text-[2.5rem] font-bold leading-tight ${tone}`}>{value}</div>
      {hint && <div className="text-[1rem] font-bold text-brand-600">{hint}</div>}
    </>
  );
  return href ? <Link href={href} className={`${CARD} block px-[22px] py-5 hover:bg-surface`}>{body}</Link> : <div className={`${CARD} px-[22px] py-5`}>{body}</div>;
}

export default function HodHome({ data, name }: { data: any; name: string }) {
  const { att } = useAttendanceToday();
  const [leaves, setLeaves] = useState<Leave[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const isHod = typeof window !== "undefined" && localStorage.getItem("role") === "hod"; // only HODs may decide leave (API rule)

  useEffect(() => { apiJson<Leave[]>("/leave/pending").then(setLeaves).catch(() => setLeaves([])); }, []);

  async function decide(l: Leave, decision: "approve" | "reject") {
    setBusy(l.id);
    try {
      await apiJson(`/leave/${l.id}/hod-decide`, { method: "POST", body: JSON.stringify({ decision }) });
      setLeaves((list) => (list ?? []).filter((x) => x.id !== l.id));
      toast.success(decision === "approve" ? `Approved leave for ${l.user.name}` : `Rejected leave for ${l.user.name}`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  const kaizens = data.pendingKaizens ?? 0;
  const sops = data.sopsPending ?? 0;
  const waiting = (leaves?.length ?? 0) + (kaizens > 0 ? 1 : 0) + (sops > 0 ? 1 : 0);

  return (
    <div className="space-y-7">
      <PageTitle title={`${greeting()}, ${firstName(name) || "there"}`} subtitle={`${todayLong()} · your department`}>
        {att?.checkIn && <Chip tone="success">✓ You checked in at {timeOf(att.checkIn)}</Chip>}
      </PageTitle>

      <section aria-label="My team today">
        <h2 className="mb-3.5 text-[1.375rem] font-bold">My team today</h2>
        {/* TODO(backend): Present / Not checked in / On leave / Tasks overdue need a team attendance API for HODs
            (GET /attendance/team is HR/admin only). Showing the numbers the dashboard already gives. */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Team members" value={data.teamSize ?? 0} tone="text-ink" href="/employees" />
          <Stat label="Leave waiting" value={data.pendingLeaves ?? 0} tone="text-[#1D4ED8]" href="/leave" />
          <Stat label="Tasks not started" value={data.tasks?.pending ?? 0} tone="text-[#A16207]" href="/tasks" hint="Open tasks" />
          <Stat label="Tasks in progress" value={data.tasks?.in_progress ?? 0} tone="text-[#1D4ED8]" href="/tasks" />
        </div>
      </section>

      <section className={`${CARD} p-6 sm:px-7`} aria-label="Waiting for your approval">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[1.5rem] font-bold">
            Waiting for your approval{" "}
            <span className="ml-1.5 inline-block rounded-full bg-brand px-3 py-0.5 align-middle text-[1.0625rem] text-white">{waiting}</span>
          </h2>
          <Link href="/leave" className="text-[1.125rem] font-bold text-brand-600 underline">See all</Link>
        </div>

        {leaves === null ? <p className="py-6 text-ink-muted">Loading…</p>
          : waiting === 0 ? <Empty title="Nothing waiting" hint="Leave requests and ideas from your team will appear here." />
          : (<>
              {leaves.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-4 border-b border-divider py-5">
                  <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-[#E7E5E4] text-[1.125rem] font-bold" aria-hidden>{initials(l.user.name)}</span>
                  <div className="min-w-0 flex-[1_1_240px]">
                    <div className="text-[1.1875rem] font-bold">{l.user.name} · {typeLabel(l.type)}{l.days ? `, ${l.days} day${l.days === 1 ? "" : "s"}` : ""}</div>
                    <div className="mt-1 text-[1.0625rem] text-ink-muted">{fmt(l.startDate)} – {fmt(l.endDate)}{l.reason ? ` · “${l.reason}”` : ""}</div>
                  </div>
                  {isHod ? (
                    <div className="flex gap-2.5">
                      <button type="button" onClick={() => decide(l, "reject")} disabled={busy === l.id} className={BTN_DANGER_OUTLINE}>Reject</button>
                      <button type="button" onClick={() => decide(l, "approve")} disabled={busy === l.id} className={`${BTN_GREEN} px-7`}>Approve</button>
                    </div>
                  ) : <Link href="/leave" className={BTN_OUTLINE}>Open</Link>}
                </div>
              ))}
              {kaizens > 0 && (
                <div className="flex flex-wrap items-center gap-4 border-b border-divider py-5">
                  <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-[#FEF3C7] text-[#92400E]" aria-hidden>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg>
                  </span>
                  <div className="min-w-0 flex-[1_1_240px]">
                    <div className="text-[1.1875rem] font-bold">{kaizens} kaizen idea{kaizens === 1 ? "" : "s"} to review</div>
                    <div className="mt-1 text-[1.0625rem] text-ink-muted">Needs your review before it goes to the plant</div>
                  </div>
                  <Link href="/kaizen" className={BTN_OUTLINE}>Open ideas</Link>
                </div>
              )}
              {sops > 0 && (
                <div className="flex flex-wrap items-center gap-4 pb-1 pt-5">
                  <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-[#DCFCE7] text-[#166534]" aria-hidden>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3h11l3 3v15H5zM9 9h6M9 13h6M9 17h4" /></svg>
                  </span>
                  <div className="min-w-0 flex-[1_1_240px]">
                    <div className="text-[1.1875rem] font-bold">{sops} SOP{sops === 1 ? "" : "s"} waiting for your review</div>
                  </div>
                  <Link href="/sops" className={BTN_OUTLINE}>Review SOPs</Link>
                </div>
              )}
            </>)}
      </section>

      <section className={`${CARD} flex flex-col gap-3.5 p-6 sm:px-7`} aria-label="Quick actions">
        <h2 className="text-[1.375rem] font-bold">Quick actions</h2>
        <div className="grid gap-3.5 sm:grid-cols-3">
          <Link href="/tasks" className={`${BTN_PRIMARY} justify-start`}>Give a task to my team</Link>
          <Link href="/notices" className={`${BTN_OUTLINE} justify-start`}>Post a notice</Link>
          <Link href="/kra/team" className={`${BTN_OUTLINE} justify-start`}>Rate my team’s KRA</Link>
        </div>
        {/* TODO(backend): "Not checked in yet" list (names) needs a department attendance API for HODs */}
      </section>
    </div>
  );
}
