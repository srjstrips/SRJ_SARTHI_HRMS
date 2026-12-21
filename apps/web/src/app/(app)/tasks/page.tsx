"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { Button, Kpi, Card, Input, Select, Badge, Modal, Table, Thead, Tr, Th, Td, Field, Textarea, PageHeader, EmptyState } from "@/components/ui";
import { TasksIcon, PlusIcon, InboxIcon } from "@/components/icons";

type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high";
  status: "pending" | "in_progress" | "completed" | "cancelled";
  dueDate: string | null;
  assignedBy: { id: number; name: string };
  assignedTo: { id: number; name: string };
};
type Stats = { myOpen: number; overdue: number; doneThisWeek: number };

const STATUS_LABEL: Record<Task["status"], string> = {
  pending: "Pending", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled",
};

const SCOPES = [
  { v: "mine", label: "My tasks" },
  { v: "assigned_by_me", label: "Assigned by me" },
  { v: "team", label: "Team" },
] as const;

export default function TasksPage() {
  const [scope, setScope] = useState<(typeof SCOPES)[number]["v"]>("mine");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats>({ myOpen: 0, overdue: 0, doneThisWeek: 0 });
  const [showNew, setShowNew] = useState(false);
  const [role, setRole] = useState<string | null>(null);

  async function load() {
    const [t, s] = await Promise.all([
      apiJson<Task[]>(`/tasks?scope=${scope}`),
      apiJson<Stats>("/tasks/stats"),
    ]);
    setTasks(t);
    setStats(s);
  }
  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => alert(e.message)); }, [scope]);

  async function setStatus(id: number, status: Task["status"]) {
    try {
      await apiJson(`/tasks/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load();
    } catch (e) { alert((e as Error).message); }
  }

  const priorityTone = (p: Task["priority"]) => p === "high" ? "danger" : p === "medium" ? "warning" : "neutral";
  const statusTone = (s: Task["status"]) => s === "completed" ? "success" : s === "in_progress" ? "info" : s === "cancelled" ? "danger" : "neutral";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        subtitle="Manage work assigned to you and your team"
        action={role && ["super_admin", "director", "hr", "hod"].includes(role) && (
          <Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> New task</Button>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Open" value={stats.myOpen} icon={<TasksIcon size={20} />} />
        <Kpi label="Overdue" value={stats.overdue} icon={<TasksIcon size={20} />} />
        <Kpi label="Done this week" value={stats.doneThisWeek} icon={<TasksIcon size={20} />} />
      </div>

      <div className="flex flex-wrap gap-2">
        {SCOPES.filter((s) => s.v !== "team" || ["hod", "super_admin", "director", "hr"].includes(role ?? "")).map((s) => (
          <Button key={s.v} variant={scope === s.v ? "primary" : "secondary"} size="sm" onClick={() => setScope(s.v)}>
            {s.label}
          </Button>
        ))}
      </div>

      {tasks.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<InboxIcon size={38} />} title="No tasks" /></Card>
      ) : (
        <>
        {/* Phones: one card per task */}
        <div className="space-y-3 md:hidden">
          {tasks.map((t) => (
            <Card key={t.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/tasks/${t.id}`} className="font-medium text-ink hover:text-brand">{t.title}</Link>
                <Badge tone={statusTone(t.status)} className="shrink-0">{STATUS_LABEL[t.status] ?? t.status}</Badge>
              </div>
              {t.description && <div className="line-clamp-2 text-[12px] text-ink-muted">{t.description}</div>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-secondary">
                <span>{t.assignedTo.name}</span>
                <span>Due {t.dueDate ? new Date(t.dueDate).toLocaleDateString("en-IN") : "—"}</span>
                <Badge tone={priorityTone(t.priority)} className="capitalize">{t.priority}</Badge>
              </div>
              <div className="flex gap-4 border-t border-line pt-2">
                <Link href={`/tasks/${t.id}`} className="text-[13px] text-ink-secondary hover:text-ink">View</Link>
                {t.status === "pending" && (
                  <button onClick={() => setStatus(t.id, "in_progress")} className="text-[13px] text-brand">Start</button>
                )}
                {t.status !== "completed" && t.status !== "cancelled" && (
                  <button onClick={() => setStatus(t.id, "completed")} className="text-[13px] text-success">Complete</button>
                )}
              </div>
            </Card>
          ))}
        </div>
        {/* Tablets and desktops: table */}
        <div className="hidden md:block">
        <Table>
          <Thead>
            <tr>
              <Th>Title</Th><Th>Assignee</Th><Th>Priority</Th><Th>Due</Th><Th>Status</Th><Th align="right">Actions</Th>
            </tr>
          </Thead>
          <tbody>
            {tasks.map((t) => (
              <Tr key={t.id}>
                <Td className="min-w-[16rem]">
                  <Link href={`/tasks/${t.id}`} className="font-medium text-ink hover:text-brand">{t.title}</Link>
                  {t.description && <div className="line-clamp-2 text-[12px] text-ink-muted">{t.description}</div>}
                </Td>
                <Td className="whitespace-nowrap">{t.assignedTo.name}</Td>
                <Td><Badge tone={priorityTone(t.priority)} className="capitalize">{t.priority}</Badge></Td>
                <Td className="whitespace-nowrap">{t.dueDate ? new Date(t.dueDate).toLocaleDateString("en-IN") : "—"}</Td>
                <Td className="whitespace-nowrap"><Badge tone={statusTone(t.status)}>{STATUS_LABEL[t.status] ?? t.status}</Badge></Td>
                <Td align="right">
                  <div className="flex justify-end gap-3 whitespace-nowrap">
                    <Link href={`/tasks/${t.id}`} className="text-[13px] text-ink-secondary hover:text-ink">View</Link>
                    {t.status === "pending" && (
                      <button onClick={() => setStatus(t.id, "in_progress")} className="text-[13px] text-brand hover:text-brand-hover">Start</button>
                    )}
                    {t.status !== "completed" && t.status !== "cancelled" && (
                      <button onClick={() => setStatus(t.id, "completed")} className="text-[13px] text-success">Complete</button>
                    )}
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        </div>
        </>
      )}

      <NewTaskModal open={showNew} onClose={() => setShowNew(false)} onCreated={load} />
    </div>
  );
}

function NewTaskModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", description: "", assignedToId: 0, dueDate: "", priority: "medium" as "low" | "medium" | "high", taskType: "regular" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [employees, setEmployees] = useState<{ id: number; name: string; department?: { name: string } | null }[]>([]);

  useEffect(() => {
    if (!open) return;
    apiJson<{ items: { id: number; name: string; department?: { name: string } | null }[] }>("/users?status=active")
      .then((r) => setEmployees(r.items ?? []))
      .catch(() => {});
  }, [open]);

  async function submit() {
    setErr(null);
    if (!form.title.trim() || !form.assignedToId) return setErr("Title and assignee required");
    setBusy(true);
    try {
      await apiJson("/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          description: form.description || undefined,
          assignedToId: form.assignedToId,
          dueDate: form.dueDate || undefined,
          priority: form.priority,
          taskType: form.taskType,
        }),
      });
      onClose();
      onCreated();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="New task" footer={
      <>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} disabled={busy}>{busy ? "Creating…" : "Create"}</Button>
      </>
    }>
      <div className="space-y-3">
        <Field label="Title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Task title" /></Field>
        <Field label="Description"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional details" /></Field>
        <Field label="Assign to">
          <Select value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: Number(e.target.value) })}>
            <option value={0}>— Select employee —</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}{emp.department ? ` (${emp.department.name})` : ""}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as typeof form.priority })}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </Select>
          </Field>
        </div>
        <Field label="Task type">
          <Select value={form.taskType} onChange={(e) => setForm({ ...form, taskType: e.target.value })}>
            <option value="regular">Regular</option>
            <option value="kra">KRA</option>
            <option value="project">Project</option>
            <option value="checklist">Checklist</option>
          </Select>
        </Field>
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
