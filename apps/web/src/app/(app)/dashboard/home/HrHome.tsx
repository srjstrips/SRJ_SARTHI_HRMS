"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, BTN_OUTLINE, BTN_PRIMARY, PageTitle, todayLong } from "@/components/kit";


function BigStat({ label, value, tone, href, cta }: { label: string; value: number; tone: string; href: string; cta: string }) {
  return (
    <Link href={href} className={`${CARD} flex flex-col gap-1 px-6 py-[22px] hover:bg-surface`}>
      <span className="text-base text-ink-muted">{label}</span>
      <span className={`text-[2rem] font-bold leading-tight ${tone}`}>{value}</span>
      <span className="text-base font-bold text-brand-600">{cta} →</span>
    </Link>
  );
}

export default function HrHome({ data, pendingSignups }: { data: any; pendingSignups: React.ReactNode }) {
  const [sops, setSops] = useState<number | null>(null);

  useEffect(() => {
    apiJson<unknown[]>("/sops?status=reviewed").then((l) => setSops(l.length)).catch(() => setSops(null));
  }, []);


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
          <div className="flex-[1_1_300px] text-base"><b>All clear:</b> no pending sign-ups, no leave requests waiting and no open complaints.</div>
          <span className="text-base text-[#166534]">Kaizen ideas this month: {data.kaizenThisMonth ?? 0}</span>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          {attention.map((a) => <BigStat key={a.label} label={a.label} value={a.value} tone="text-[#B91C1C]" href={a.href} cta={a.cta} />)}
        </div>
      )}

      {pendingSignups}

      {sops !== null && (
        <section className={`${CARD} p-6 sm:px-7`} aria-label="SOPs waiting">
          <h2 className="mb-3.5 text-[1.25rem] font-bold">SOPs waiting for director sign-off</h2>
          <div className="flex flex-wrap items-center gap-4">
            <span className={`text-[2rem] font-bold ${sops > 0 ? "text-[#A16207]" : "text-[#15803D]"}`}>{sops}</span>
            <span className="flex-[1_1_280px] text-base text-ink-secondary">{sops > 0 ? "These SOPs were reviewed by the HOD and need the director." : "Nothing is waiting right now."}</span>
            <Link href="/sops" className={BTN_OUTLINE}>Review SOPs</Link>
          </div>
        </section>
      )}
    </div>
  );
}
