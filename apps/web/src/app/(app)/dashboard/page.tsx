"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Kpi, Card, CardHeader, Badge, PageHeader, EmptyState } from "@/components/ui";
import { UsersIcon, TasksIcon, LeaveIcon, KraIcon, KaizenIcon, ReportIcon, ComplaintIcon } from "@/components/icons";
import Link from "next/link";
import WorkerHome from "./home/WorkerHome";
import HodHome from "./home/HodHome";
import HrHome from "./home/HrHome";
import { toast } from "@/lib/toast";

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [role, setRole] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const r = localStorage.getItem("role");
    setRole(r);
    setName(localStorage.getItem("userName") ?? "");
    apiJson("/dashboard").then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="text-danger text-base">{err}</div>;
  if (!data) return <div className="text-ink-muted text-base animate-pulse">Loading dashboard…</div>;

  const birthdays = <BirthdayCard birthdays={data.birthdays} />;
  if (role === "super_admin" || role === "hr") return <><HrHome data={data} pendingSignups={<PendingSignupsCard initial={data.pendingSignupList ?? []} />} />{birthdays}</>;
  // Sign-up approvers with other roles (e.g. an HR Manager) also see their pending sign-ups.
  const signups = data.canApproveSignups && (data.pendingSignupList ?? []).length > 0
    ? <div className="mb-7"><PendingSignupsCard initial={data.pendingSignupList} /></div>
    : null;
  if (role === "director") return <>{signups}<DirectorDashboard data={data} />{birthdays}</>;
  if (role === "hod" || role === "sub_hod") return <>{signups}<HodHome data={data} name={name} />{birthdays}</>;
  return <>{signups}<WorkerHome data={data} name={name} />{birthdays}</>;
}

function BirthdayCard({ birthdays }: { birthdays?: { name: string; dob: string; daysLeft: number }[] }) {
  if (!birthdays?.length) return null;
  return (
    <div className="mt-7">
      <Card>
        <CardHeader title="🎂 Upcoming Birthdays" />
        <div className="divide-y divide-divider">
          {birthdays.map((b, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="text-[1.25rem]">🎉</span>
                <span className="text-base font-medium text-ink">{b.name}</span>
              </div>
              <div className="text-right">
                <div className="text-base text-ink-muted">{new Date(b.dob).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</div>
                <div className={`text-base font-semibold ${b.daysLeft === 0 ? "text-brand-500" : "text-ink-muted"}`}>
                  {b.daysLeft === 0 ? "🎁 Today!" : `in ${b.daysLeft} day${b.daysLeft === 1 ? "" : "s"}`}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function PendingSignupsCard({ initial }: { initial: any[] }) {
  const [list, setList] = useState(initial);
  const [busy, setBusy] = useState<number | null>(null);
  if (!list.length) return null;

  async function approve(id: number) {
    setBusy(id);
    try {
      await apiJson(`/signup/${id}/approve`, { method: "POST" });
      setList((l) => l.filter((s) => s.id !== id));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <Card>
      <CardHeader title="Pending Signups" action={<Link href="/signups/pending" className="text-base text-brand">View all →</Link>} />
      <div className="divide-y divide-divider">
        {list.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <div className="truncate text-base font-medium text-ink">{s.name} <span className="text-ink-muted font-normal">@{s.username}</span></div>
              <div className="truncate text-base text-ink-muted">
                {[s.designation, s.department?.name].filter(Boolean).join(" · ") || "—"} · {new Date(s.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </div>
            </div>
            <button onClick={() => approve(s.id)} disabled={busy === s.id}
              className="shrink-0 rounded-md bg-brand px-3 py-1.5 text-base font-medium text-white disabled:opacity-50">
              {busy === s.id ? "…" : "Approve"}
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

function DirectorDashboard({ data }: { data: any }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Director Dashboard" subtitle="Company-wide performance overview" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total Employees" value={data.employees ?? 0} icon={<UsersIcon size={20} />} viewHref="/employees" />
        <Kpi label="HODs" value={data.hodCount ?? 0} icon={<UsersIcon size={20} />} />
        <Kpi label="Tasks Pending" value={data.tasks?.pending ?? 0} icon={<TasksIcon size={20} />} viewHref="/tasks" />
        <Kpi label="Tasks Completed" value={data.tasks?.completed ?? 0} icon={<TasksIcon size={20} />} />
        <Kpi label="Projects Active" value={data.projects?.in_progress ?? 0} icon={<ReportIcon size={20} />} viewHref="/projects" />
        <Kpi label="Projects Completed" value={data.projects?.completed ?? 0} icon={<ReportIcon size={20} />} viewHref="/projects" />
        <Kpi label="HOD Ratings Pending" value="—" icon={<KraIcon size={20} />} viewHref="/kra/director" />
      </div>
      {data.kpiTrend?.length > 0 && (
        <Card>
          <CardHeader title="KPI Trend (Last 6 months)" />
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead className="bg-[#FAFAFA] text-ink-muted">
                <tr>
                  <th className="px-4 py-2 text-left">Month</th>
                  <th className="px-4 py-2 text-right">Avg Self Rating</th>
                  <th className="px-4 py-2 text-right">Avg HOD Rating</th>
                </tr>
              </thead>
              <tbody>
                {data.kpiTrend.map((row: any) => (
                  <tr key={row.ratingMonth} className="border-t border-divider">
                    <td className="px-4 py-2">{row.ratingMonth}</td>
                    <td className="px-4 py-2 text-right">{row._avg?.selfRating != null ? Number(row._avg.selfRating).toFixed(1) : "—"}</td>
                    <td className="px-4 py-2 text-right">{row._avg?.hodRating != null ? Number(row._avg.hodRating).toFixed(1) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

