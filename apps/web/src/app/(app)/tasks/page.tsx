"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { Button, Card, Input, Select, Modal, Field, Textarea } from "@/components/ui";
import { toast } from "@/lib/toast";
import { CARD, BTN, BTN_PRIMARY, BTN_OUTLINE, Chip, Empty, PageTitle, dueInfo } from "@/components/kit";

type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high";
  status: "pending" | "in_progress" | "completed" | "cancelled";
  dueDate: string | null;
  assignedBy: { id: number; name: string };
  assignedTo: { id: number; name: string };
  subtasks?: { id: number; status: string }[];
};

/** Roles that may hand out tasks. Employees cannot. */
const CAN_ASSIGN = ["super_admin", "director", "hr", "hod", "sub_hod"];
const CAN_SEE_TEAM = ["hod", "super_admin", "director", "hr"];
type Scope = "own_department" | "any_department";
type Tab = "mine" | "assigned_by_me" | "team";
type Filter = "all" | "today" | "late" | "done";

const isOpen = (t: Task) => t.status === "pending" || t.status === "in_progress";
const STEPS: { v: Task["status"]; label: string }[] = [
  { v: "pending", label: "Not started" },
  { v: "in_progress", label: "Working on it" },
  { v: "completed", label: "Done" },
];

export default function TasksPage() {
  const [role, setRole] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("mine");
  const [filter, setFilter] = useState<Filter>("all");
  const [lists, setLists] = useState<Record<Tab, Task[] | null>>({ mine: null, assigned_by_me: null, team: null });
  const [showNew, setShowNew] = useState(false);
  const [acting, setActing] = useState<number | null>(null);
  const [stats, setStats] = useState<{ myOpen: number; overdue: number; doneThisWeek: number } | null>(null);

  async function load(r = role) {
    const tabs: Tab[] = ["mine", "assigned_by_me", ...(r && CAN_SEE_TEAM.includes(r) ? (["team"] as Tab[]) : [])];
    const res = await Promise.all(tabs.map((t) => apiJson<Task[]>(`/tasks?scope=${t}`).catch(() => [] as Task[])));
    setLists((prev) => ({ ...prev, ...Object.fromEntries(tabs.map((t, i) => [t, res[i]])) }));
    apiJson<typeof stats>("/tasks/stats").then(setStats).catch(() => {});
  }
  useEffect(() => { const r = localStorage.getItem("role"); setRole(r); load(r).catch((e) => toast.error(e.message)); }, []);
  useEffect(() => { setFilter("all"); }, [tab]);

  async function setStatus(id: number, status: Task["status"]) {
    setActing(id);
    try {
      await apiJson(`/tasks/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      toast.success(status === "completed" ? "Task marked as done" : status === "in_progress" ? "Task started" : "Task moved back to not started");
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setActing(null); }
  }

  const all = lists[tab] ?? [];
  const counts = useMemo(() => ({
    all: all.filter(isOpen).length,
    today: all.filter((t) => isOpen(t) && dueInfo(t.dueDate)?.label === "Due today").length,
    late: all.filter((t) => isOpen(t) && dueInfo(t.dueDate)?.label === "Late").length,
    done: all.filter((t) => t.status === "completed").length,
  }), [all]);
  const shown = all.filter((t) =>
    filter === "done" ? t.status === "completed"
    : filter === "today" ? isOpen(t) && dueInfo(t.dueDate)?.label === "Due today"
    : filter === "late" ? isOpen(t) && dueInfo(t.dueDate)?.label === "Late"
    : isOpen(t));

  const tabs: { v: Tab; label: string; n?: number }[] = [
    { v: "mine", label: "For me", n: (lists.mine ?? []).filter(isOpen).length },
    { v: "assigned_by_me", label: "Given by me", n: (lists.assigned_by_me ?? []).filter(isOpen).length },
    ...(role && CAN_SEE_TEAM.includes(role) ? [{ v: "team" as Tab, label: "My team" }] : []),
  ];
  const pills: { v: Filter; label: string; n: number }[] = [
    { v: "all", label: "All", n: counts.all }, { v: "today", label: "Due today", n: counts.today },
    { v: "late", label: "Late", n: counts.late }, { v: "done", label: "Done", n: counts.done },
  ];

  return (
    <div className="space-y-6">
      <PageTitle title="Tasks" subtitle="Work given to you, and work you gave to others.">
        {role && CAN_ASSIGN.includes(role) && <button type="button" onClick={() => setShowNew(true)} className={BTN_PRIMARY}>+ New task</button>}
      </PageTitle>

      {stats && (
        <div className="grid grid-cols-3 gap-3">
          {([["Open", stats.myOpen, "text-blue-700"], ["Overdue", stats.overdue, "text-red-700"], ["Done (7 days)", stats.doneThisWeek, "text-green-700"]] as const).map(([label, n, color]) => (
            <div key={label} className="rounded-[16px] border border-line bg-white p-4 text-center">
              <div className={`text-[1.5rem] font-bold ${color}`}>{n}</div>
              <div className="text-base text-ink-muted">{label}</div>
            </div>
          ))}
        </div>
      )}

      {role === "super_admin" && <AssignRuleCard />}

      <div role="tablist" aria-label="Task lists" className="flex gap-1 overflow-x-auto border-b-2 border-line">
        {tabs.map((t) => (
          <button key={t.v} role="tab" type="button" aria-selected={tab === t.v} onClick={() => setTab(t.v)}
            className={`-mb-0.5 min-h-[44px] whitespace-nowrap border-b-4 px-4 text-base font-bold sm:px-6 ${tab === t.v ? "border-brand text-brand-600" : "border-transparent text-ink-secondary hover:text-ink"}`}>
            {t.label}{t.n !== undefined ? ` (${t.n})` : ""}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2.5" role="group" aria-label="Filter">
        {pills.map((p) => (
          <button key={p.v} type="button" onClick={() => setFilter(p.v)} aria-pressed={filter === p.v}
            className={`${BTN} min-h-[44px] border-2 px-4 text-base ${filter === p.v ? "border-brand bg-brand-light text-brand-600" : "border-line bg-white text-ink-secondary hover:bg-surface"}`}>
            {p.label} · {p.n}
          </button>
        ))}
      </div>

      {lists[tab] === null ? <p className="text-ink-muted">Loading tasks…</p> : shown.length === 0 ? (
        <div className={`${CARD} p-8`}>
          <Empty title={filter === "done" ? "Nothing finished yet" : "No tasks here"} hint={tab === "mine" ? "New tasks from your HOD will show here." : undefined} />
          {role && CAN_ASSIGN.includes(role) && <div className="mt-4 text-center"><button type="button" onClick={() => setShowNew(true)} className={BTN_PRIMARY}>+ New task</button></div>}
        </div>
      ) : (
        <div className="space-y-4">
          {shown.map((t) => {
            const due = dueInfo(t.dueDate);
            const subs = t.subtasks ?? [];
            const subDone = subs.filter((x) => x.status === "completed").length;
            const mineTab = tab === "mine";
            return (
              <article key={t.id} className={`${CARD} p-5 sm:p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="min-w-0 flex-1 text-[1.25rem] font-bold"><Link href={`/tasks/${t.id}`} className="hover:text-brand-600">{t.title}</Link></h2>
                  {t.status === "completed" ? <Chip tone="success">Done</Chip> : due ? <Chip tone={due.tone}>{due.label}</Chip> : null}
                </div>
                {t.description && <p className="mt-2 line-clamp-2 text-base text-ink-secondary">{t.description}</p>}
                {subs.length > 0 && (
                  <div className="mt-3 flex items-center gap-3.5">
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#F5F5F4]" role="progressbar" aria-valuenow={subDone} aria-valuemin={0} aria-valuemax={subs.length}>
                      <div className="h-full rounded-full bg-success" style={{ width: `${(subDone / subs.length) * 100}%` }} />
                    </div>
                    <span className="text-base font-bold">{subDone} of {subs.length} done</span>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-base text-ink-muted">
                    {mineTab ? `Given by ${t.assignedBy.name}` : `For ${t.assignedTo.name} · given by ${t.assignedBy.name}`}
                  </span>
                  {t.status !== "cancelled" && (
                    <div role="group" aria-label="Task status" className="flex w-full overflow-hidden rounded-[12px] border-2 border-line sm:w-auto">
                      {STEPS.map((st, i) => {
                        const on = t.status === st.v;
                        return (
                          <button key={st.v} type="button" disabled={acting === t.id || on} aria-pressed={on} onClick={() => setStatus(t.id, st.v)}
                            className={`min-h-[44px] flex-1 px-3 text-base font-bold sm:px-4 sm:text-base ${i > 0 ? "border-l-2 border-line" : ""} ${
                              on ? (st.v === "completed" ? "bg-success text-white" : st.v === "in_progress" ? "bg-[#1D4ED8] text-white" : "bg-[#44403C] text-white") : "bg-white text-ink-secondary hover:bg-surface"}`}>
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="mt-3"><Link href={`/tasks/${t.id}`} className="text-base font-bold text-brand-600 underline">Open details</Link></div>
              </article>
            );
          })}
        </div>
      )}

      <NewTaskModal open={showNew} onClose={() => setShowNew(false)} onCreated={() => { toast.success("Task created"); load(); }} />
    </div>
  );
}

/** Super admin only: whether HODs may assign outside their own department. */
function AssignRuleCard() {
  const [scope, setScope] = useState<Scope | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiJson<{ hodAssignScope: Scope }>("/tasks/settings").then((s) => setScope(s.hodAssignScope)).catch(() => {});
  }, []);

  async function change(next: Scope) {
    setBusy(true);
    try {
      const s = await apiJson<{ hodAssignScope: Scope }>("/tasks/settings", {
        method: "PATCH", body: JSON.stringify({ hodAssignScope: next }),
      });
      setScope(s.hodAssignScope);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  if (!scope) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <div className="text-base font-medium text-ink">HODs can assign tasks to</div>
        <div className="text-base text-ink-muted">Directors, HR and Super admin can always assign to anyone. Employees cannot assign tasks.</div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} variant={scope === "own_department" ? "primary" : "secondary"} onClick={() => change("own_department")}>Own department</Button>
        <Button size="sm" disabled={busy} variant={scope === "any_department" ? "primary" : "secondary"} onClick={() => change("any_department")}>Any department</Button>
      </div>
    </Card>
  );
}

type Assignee = { id: number; name: string; designation: string | null; department: { name: string } | null };

function NewTaskModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const empty = { title: "", description: "", assignedToId: 0, dueDate: "", priority: "medium" as "low" | "medium" | "high" };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Assignee[]>([]);

  useEffect(() => {
    if (!open) return;
    setForm(empty);
    setErr(null);
    // The server only returns people this login is allowed to assign to.
    apiJson<Assignee[]>("/tasks/assignees").then(setEmployees).catch((e) => setErr((e as Error).message));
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
          <p className="mt-1 text-base text-ink-muted">{employees.length} people you can assign to</p>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as typeof form.priority })}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </Select>
          </Field>
        </div>
        {err && <p className="text-base text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
