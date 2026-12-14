"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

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

const SCOPES = [
  { v: "mine", label: "My tasks" },
  { v: "assigned_by_me", label: "Assigned by me" },
  { v: "team", label: "Team" },
] as const;

const PRIORITY_BADGE: Record<string, string> = {
  low: "bg-slate-200 text-slate-700",
  medium: "bg-amber-100 text-amber-800",
  high: "bg-red-100 text-red-800",
};

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-slate-200 text-slate-700",
  in_progress: "bg-blue-100 text-blue-800",
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-800",
};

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

  useEffect(() => {
    setRole(localStorage.getItem("role"));
    load().catch((e) => alert(e.message));
  }, [scope]);

  async function setStatus(id: number, status: Task["status"]) {
    try {
      await apiJson(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Tasks</h1>
        {role && ["super_admin", "director", "hr", "hod"].includes(role) && (
          <button onClick={() => setShowNew(true)} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            + New task
          </button>
        )}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Stat label="Open" value={stats.myOpen} />
        <Stat label="Overdue" value={stats.overdue} tone="red" />
        <Stat label="Done this week" value={stats.doneThisWeek} tone="green" />
      </div>

      <div className="mt-6 flex gap-2">
        {SCOPES.filter((s) => s.v !== "team" || role === "hod" || role === "super_admin").map((s) => (
          <button
            key={s.v}
            onClick={() => setScope(s.v)}
            className={`rounded px-3 py-1 text-sm ${scope === s.v ? "bg-slate-900 text-white" : "border"}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-100">
            <tr>
              <th className="px-3 py-2 text-left">Title</th>
              <th className="px-3 py-2 text-left">Assignee</th>
              <th className="px-3 py-2 text-left">Priority</th>
              <th className="px-3 py-2 text-left">Due</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tasks.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">No tasks.</td></tr>
            )}
            {tasks.map((t) => (
              <tr key={t.id} className="border-t border-slate-200">
                <td className="px-3 py-2">
                  <div className="font-medium">{t.title}</div>
                  {t.description && <div className="text-xs text-slate-500">{t.description}</div>}
                </td>
                <td className="px-3 py-2">{t.assignedTo.name}</td>
                <td className="px-3 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs ${PRIORITY_BADGE[t.priority]}`}>
                    {t.priority}
                  </span>
                </td>
                <td className="px-3 py-2">{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "—"}</td>
                <td className="px-3 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs ${STATUS_BADGE[t.status]}`}>
                    {t.status}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  {t.status !== "completed" && t.status !== "cancelled" && (
                    <>
                      {t.status === "pending" && (
                        <button onClick={() => setStatus(t.id, "in_progress")} className="mr-2 text-xs text-blue-600 underline">
                          Start
                        </button>
                      )}
                      <button onClick={() => setStatus(t.id, "completed")} className="text-xs text-emerald-600 underline">
                        Complete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showNew && <NewTaskModal onClose={() => setShowNew(false)} onCreated={load} />}
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "red" | "green" }) {
  const color = tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : "text-slate-900";
  return (
    <div className="rounded border border-slate-200 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function NewTaskModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    title: "",
    description: "",
    assignedToId: 0,
    dueDate: "",
    priority: "medium" as "low" | "medium" | "high",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!form.title.trim() || !form.assignedToId) {
      setErr("Title and assignee required");
      return;
    }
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
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded bg-white p-6">
        <h2 className="text-lg font-semibold">New task</h2>
        <div className="mt-4 space-y-3">
          <input className="w-full rounded border px-3 py-2" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="w-full rounded border px-3 py-2" rows={3} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <input
            type="number"
            className="w-full rounded border px-3 py-2"
            placeholder="Assignee user ID"
            value={form.assignedToId || ""}
            onChange={(e) => setForm({ ...form, assignedToId: Number(e.target.value) })}
          />
          <div className="grid grid-cols-2 gap-3">
            <input type="date" className="rounded border px-3 py-2" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            <select className="rounded border px-3 py-2" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as typeof form.priority })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded border px-4 py-2 text-sm">Cancel</button>
          <button onClick={submit} disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            {busy ? "Creating…" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
