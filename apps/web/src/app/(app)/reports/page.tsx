"use client";
import { useState } from "react";
import { apiJson } from "@/lib/api";
import { PageHeader, Card, Button, Field, Select, Input } from "@/components/ui";
import { ReportIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

function toCSV(rows: Record<string, any>[], cols: string[]): string {
  const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [cols.join(","), ...rows.map((r) => cols.map((c) => escape(r[c])).join(","))].join("\n");
}

function download(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [leaveMonth, setLeaveMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [taskStatus, setTaskStatus] = useState("");
  const [attMonth, setAttMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [busy, setBusy] = useState<string | null>(null);

  async function exportLeave() {
    setBusy("leave");
    try {
      const year = leaveMonth.split("-")[0];
      const all = await apiJson<any[]>(`/leave/all?year=${year}`).catch(() => []);
      const cols = ["id", "userName", "type", "startDate", "endDate", "days", "status", "reason", "hodRemark", "hrRemark"];
      const rows = (all ?? []).map((l: any) => ({
        id: l.id,
        userName: l.user?.name ?? "",
        type: l.type,
        startDate: l.startDate?.slice(0, 10),
        endDate: l.endDate?.slice(0, 10),
        days: l.days,
        status: l.status,
        reason: l.reason,
        hodRemark: l.hodRemark ?? "",
        hrRemark: l.hrRemark ?? "",
      }));
      download(`leave-report-${year}.csv`, toCSV(rows, cols));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  async function exportTasks() {
    setBusy("tasks");
    try {
      const params = new URLSearchParams();
      if (taskStatus) params.set("status", taskStatus);
      const data = await apiJson<any[]>(`/tasks?${params}&scope=team`);
      const cols = ["id", "title", "assignedTo", "assignedBy", "priority", "status", "dueDate", "taskType"];
      const rows = (data ?? []).map((t: any) => ({
        id: t.id,
        title: t.title,
        assignedTo: t.assignedTo?.name ?? "",
        assignedBy: t.assignedBy?.name ?? "",
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate?.slice(0, 10) ?? "",
        taskType: t.taskType ?? "",
      }));
      download(`tasks-report${taskStatus ? `-${taskStatus}` : ""}.csv`, toCSV(rows, cols));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  async function exportAttendance() {
    setBusy("att");
    try {
      const data = await apiJson<any[]>(`/attendance/my?month=${attMonth}`);
      const cols = ["date", "checkIn", "checkOut", "duration", "status", "note"];
      const rows = (data ?? []).map((r: any) => {
        const cin = r.checkIn ? new Date(r.checkIn) : null;
        const cout = r.checkOut ? new Date(r.checkOut) : null;
        const dur = cin && cout ? `${Math.floor((cout.getTime() - cin.getTime()) / 3600000)}h ${Math.floor(((cout.getTime() - cin.getTime()) % 3600000) / 60000)}m` : "";
        return {
          date: r.date?.slice(0, 10),
          checkIn: cin?.toLocaleTimeString("en-IN") ?? "",
          checkOut: cout?.toLocaleTimeString("en-IN") ?? "",
          duration: dur,
          status: r.status,
          note: r.note ?? "",
        };
      });
      download(`attendance-${attMonth}.csv`, toCSV(rows, cols));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  async function exportEmployees() {
    setBusy("emp");
    try {
      const data = await apiJson<{ items: any[] }>("/users?status=active");
      const cols = ["id", "name", "username", "email", "role", "department", "designation", "phone", "status"];
      const rows = (data.items ?? []).map((u: any) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        email: u.email ?? "",
        role: u.role,
        department: u.department?.name ?? "",
        designation: u.designation ?? "",
        phone: u.profile?.contactNumber ?? "",
        status: u.status,
      }));
      download("employees.csv", toCSV(rows, cols));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  const ReportCard = ({ title, desc, children, onExport, busyKey }: { title: string; desc: string; children?: React.ReactNode; onExport: () => void; busyKey: string }) => (
    <Card className="p-5 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-semibold text-ink">{title}</div>
          <div className="text-[1.125rem] text-ink-muted mt-0.5">{desc}</div>
        </div>
        <Button onClick={onExport} disabled={busy === busyKey} size="sm" variant="secondary">
          {busy === busyKey ? "Exporting…" : "Export CSV"}
        </Button>
      </div>
      {children}
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" subtitle="Export data as CSV for analysis" />

      <div className="grid gap-4 sm:grid-cols-2">
        <ReportCard title="Leave Report" desc="All leave applications with status" onExport={exportLeave} busyKey="leave">
          <Field label="Month">
            <Input type="month" value={leaveMonth} onChange={(e) => setLeaveMonth(e.target.value)} />
          </Field>
        </ReportCard>

        <ReportCard title="Tasks Report" desc="All tasks with assignee and status" onExport={exportTasks} busyKey="tasks">
          <Field label="Filter by status">
            <Select value={taskStatus} onChange={(e) => setTaskStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </Field>
        </ReportCard>

        <ReportCard title="Attendance Report" desc="Your monthly check-in/out history" onExport={exportAttendance} busyKey="att">
          <Field label="Month">
            <Input type="month" value={attMonth} onChange={(e) => setAttMonth(e.target.value)} />
          </Field>
        </ReportCard>

        <ReportCard title="Employee Directory" desc="All active employees with contact info" onExport={exportEmployees} busyKey="emp" />
      </div>
    </div>
  );
}
