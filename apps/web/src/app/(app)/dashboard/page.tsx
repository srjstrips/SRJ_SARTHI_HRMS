"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Kpi, Card, CardHeader, Badge, PageHeader, EmptyState } from "@/components/ui";
import { UsersIcon, TasksIcon, LeaveIcon, KraIcon, KaizenIcon, ReportIcon, ComplaintIcon } from "@/components/icons";
import Link from "next/link";
import { toast } from "@/lib/toast";

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [role, setRole] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const r = localStorage.getItem("role");
    setRole(r);
    apiJson("/dashboard").then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="text-danger text-sm">{err}</div>;
  if (!data) return <div className="text-ink-muted text-sm animate-pulse">Loading dashboard…</div>;

  if (role === "super_admin" || role === "hr") return <><AdminDashboard data={data} /><BirthdayCard birthdays={data.birthdays} /></>;
  if (role === "director") return <><DirectorDashboard data={data} /><BirthdayCard birthdays={data.birthdays} /></>;
  if (role === "hod" || role === "sub_hod") return <><HodDashboard data={data} /><BirthdayCard birthdays={data.birthdays} /></>;
  return <><EmployeeDashboard data={data} /><BirthdayCard birthdays={data.birthdays} /></>;
}

function BirthdayCard({ birthdays }: { birthdays?: { name: string; dob: string; daysLeft: number }[] }) {
  if (!birthdays?.length) return null;
  return (
    <div className="mt-6">
      <Card>
        <CardHeader title="🎂 Upcoming Birthdays" />
        <div className="divide-y divide-divider">
          {birthdays.map((b, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🎉</span>
                <span className="text-[14px] font-medium text-ink">{b.name}</span>
              </div>
              <div className="text-right">
                <div className="text-[12px] text-ink-muted">{new Date(b.dob).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</div>
                <div className={`text-[12px] font-semibold ${b.daysLeft === 0 ? "text-brand-500" : "text-ink-muted"}`}>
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
      <CardHeader title="Pending Signups" action={<Link href="/signups/pending" className="text-[13px] text-brand">View all →</Link>} />
      <div className="divide-y divide-divider">
        {list.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <div className="truncate text-[14px] font-medium text-ink">{s.name} <span className="text-ink-muted font-normal">@{s.username}</span></div>
              <div className="truncate text-[12px] text-ink-muted">
                {[s.designation, s.department?.name].filter(Boolean).join(" · ") || "—"} · {new Date(s.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </div>
            </div>
            <button onClick={() => approve(s.id)} disabled={busy === s.id}
              className="shrink-0 rounded-md bg-brand px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-50">
              {busy === s.id ? "…" : "Approve"}
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

function AdminDashboard({ data }: { data: any }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Admin Dashboard" subtitle="Overview of all HR operations" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Active Employees" value={data.totalEmployees ?? 0} icon={<UsersIcon size={20} />} viewHref="/employees" />
        <Kpi label="Pending Signups" value={data.pendingSignups ?? 0} icon={<UsersIcon size={20} />} viewHref="/signups/pending" />
        <Kpi label="Open Leaves" value={data.openLeaves ?? 0} icon={<LeaveIcon size={20} />} viewHref="/leave" />
        <Kpi label="Open Complaints" value={data.openComplaints ?? 0} icon={<ComplaintIcon size={20} />} viewHref="/complaints" />
        <Kpi label="Kaizen This Month" value={data.kaizenThisMonth ?? 0} icon={<KaizenIcon size={20} />} viewHref="/kaizen" />
        <Kpi label="Tasks Pending" value={data.tasks?.pending ?? 0} icon={<TasksIcon size={20} />} viewHref="/tasks" />
        <Kpi label="Tasks In Progress" value={data.tasks?.in_progress ?? 0} icon={<TasksIcon size={20} />} viewHref="/tasks" />
      </div>
      <PendingSignupsCard initial={data.pendingSignupList ?? []} />
    </div>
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
            <table className="w-full text-[13px]">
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
                    <td className="px-4 py-2 text-right">{row._avg?.selfRating?.toFixed(1) ?? "—"}</td>
                    <td className="px-4 py-2 text-right">{row._avg?.hodRating?.toFixed(1) ?? "—"}</td>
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

function HodDashboard({ data }: { data: any }) {
  return (
    <div className="space-y-6">
      <PageHeader title="HOD Dashboard" subtitle="Your team at a glance" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Team Size" value={data.teamSize ?? 0} icon={<UsersIcon size={20} />} viewHref="/employees" />
        <Kpi label="Pending Leaves" value={data.pendingLeaves ?? 0} icon={<LeaveIcon size={20} />} viewHref="/leave" />
        <Kpi label="Pending Kaizens" value={data.pendingKaizens ?? 0} icon={<KaizenIcon size={20} />} viewHref="/kaizen" />
        <Kpi label="SOPs Pending Review" value={data.sopsPending ?? 0} icon={<ReportIcon size={20} />} viewHref="/sops" />
        <Kpi label="Tasks Pending" value={data.tasks?.pending ?? 0} icon={<TasksIcon size={20} />} viewHref="/tasks" />
        <Kpi label="In Progress" value={data.tasks?.in_progress ?? 0} icon={<TasksIcon size={20} />} viewHref="/tasks" />
        <Kpi label="Completed" value={data.tasks?.completed ?? 0} icon={<TasksIcon size={20} />} />
        {(data.pendingSignups ?? 0) > 0 && (
          <Kpi label="Pending Signups" value={data.pendingSignups} icon={<UsersIcon size={20} />} viewHref="/signups/pending" />
        )}
      </div>
    </div>
  );
}

function EmployeeDashboard({ data }: { data: any }) {
  const balance = data.leaveBalance;
  return (
    <div className="space-y-6">
      <PageHeader title="My Dashboard" subtitle="Your work summary" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="My Open Tasks" value={(data.tasks?.pending ?? 0) + (data.tasks?.in_progress ?? 0)} icon={<TasksIcon size={20} />} viewHref="/tasks" />
        <Kpi label="Pending Leaves" value={data.pendingLeaves ?? 0} icon={<LeaveIcon size={20} />} viewHref="/leave" />
        <Kpi label="Kaizens Submitted" value={data.kaizenCount ?? 0} icon={<KaizenIcon size={20} />} viewHref="/kaizen" />
        <Kpi label="Tasks Done" value={data.tasks?.completed ?? 0} icon={<TasksIcon size={20} />} />
      </div>
      {balance && (
        <Card>
          <CardHeader title="Leave Balance" />
          <div className="grid grid-cols-3 gap-4 p-5 text-center">
            {[["Casual", balance.casual], ["Sick", balance.sick], ["Earned", balance.earned]].map(([label, val]) => (
              <div key={label as string}>
                <div className="text-[28px] font-bold text-brand">{Number(val).toFixed(0)}</div>
                <div className="text-[13px] text-ink-secondary">{label}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
      {data.currentMonthRatings?.length > 0 && (
        <Card>
          <CardHeader title="This Month's KRA Ratings" action={<Link href="/kra" className="text-[13px] text-brand">View all →</Link>} />
          <div className="divide-y divide-divider">
            {data.currentMonthRatings.map((r: any, i: number) => (
              <div key={i} className="flex items-center justify-between px-5 py-3">
                <span className="text-[13px] text-ink truncate max-w-[60%]">{r.kraPoint?.pointText}</span>
                <div className="flex gap-3 text-[13px]">
                  <span className="text-ink-secondary">Self: <span className="font-medium text-ink">{r.selfRating ?? "—"}</span></span>
                  <span className="text-ink-secondary">HOD: <span className="font-medium text-ink">{r.hodRating ?? "—"}</span></span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
