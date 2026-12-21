"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface Subtask { id: number; title: string; completed: boolean; assignee?: { name: string } }
interface Attachment { id: number; fileName: string; fileUrl: string }
interface Task {
  id: number; title: string; description: string; status: string; priority: string; type: string;
  dueDate: string; createdAt: string; completedAt: string | null;
  assignee?: { name: string }; creator?: { name: string };
  subtasks: Subtask[];
  attachments: Attachment[];
}

const STATUS_COLORS: Record<string, string> = {
  todo: "bg-surface text-ink-secondary",
  in_progress: "bg-blue-50 text-blue-700",
  done: "bg-green-50 text-green-700",
  cancelled: "bg-red-50 text-red-600",
};

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [newSubtask, setNewSubtask] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<Task>(`/tasks/${id}`);
      setTask(data);
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [id]);

  async function changeStatus(status: string) {
    try {
      await apiJson(`/tasks/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setTask((t) => t ? { ...t, status } : t);
    } catch { /* ignore */ }
  }

  async function toggleSubtask(subtaskId: number, completed: boolean) {
    try {
      await apiJson(`/tasks/${id}/subtasks/${subtaskId}`, { method: "PATCH", body: JSON.stringify({ completed: !completed }) });
      setTask((t) => t ? { ...t, subtasks: t.subtasks.map((s) => s.id === subtaskId ? { ...s, completed: !completed } : s) } : t);
    } catch { /* ignore */ }
  }

  async function addSubtask() {
    if (!newSubtask.trim()) return;
    setAddBusy(true);
    try {
      await apiJson(`/tasks/${id}/subtasks`, { method: "POST", body: JSON.stringify({ title: newSubtask }) });
      setNewSubtask("");
      await load();
    } catch { /* ignore */ } finally { setAddBusy(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!task) return <div className="py-20 text-center text-ink-muted">Task not found</div>;

  const doneCount = task.subtasks.filter((s) => s.completed).length;

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <a href="/tasks" className="text-sm text-ink-muted hover:text-ink">← Tasks</a>

      <div className="rounded-card border border-line bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-xl font-semibold text-ink">{task.title}</h1>
          <select value={task.status} onChange={(e) => changeStatus(e.target.value)}
            className={`rounded-full px-3 py-1 text-xs font-medium border-0 cursor-pointer focus:outline-none ${STATUS_COLORS[task.status] ?? "bg-surface text-ink-secondary"}`}>
            {["todo", "in_progress", "done", "cancelled"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
          </select>
        </div>

        <p className="mt-3 text-sm text-ink-secondary whitespace-pre-wrap">{task.description}</p>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          {[
            ["Assignee", task.assignee?.name],
            ["Created By", task.creator?.name],
            ["Type", task.type],
            ["Priority", task.priority],
            ["Due Date", task.dueDate ? new Date(task.dueDate).toLocaleDateString() : undefined],
            ["Completed At", task.completedAt ? new Date(task.completedAt).toLocaleDateString() : undefined],
          ].map(([label, value]) => (
            <div key={label as string}>
              <p className="text-xs text-ink-muted">{label}</p>
              <p className="capitalize text-ink">{value ?? "—"}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-card border border-line bg-card p-4 space-y-3">
        <h2 className="font-medium text-ink">Subtasks ({doneCount}/{task.subtasks.length})</h2>
        {task.subtasks.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={s.completed} onChange={() => toggleSubtask(s.id, s.completed)}
              className="h-4 w-4 accent-brand-500" />
            <span className={`text-sm ${s.completed ? "line-through text-ink-muted" : "text-ink"}`}>{s.title}</span>
            {s.assignee && <span className="ml-auto text-xs text-ink-muted">{s.assignee.name}</span>}
          </label>
        ))}
        <div className="flex gap-2 pt-1">
          <input value={newSubtask} onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addSubtask()}
            placeholder="Add subtask…"
            className="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <button onClick={addSubtask} disabled={addBusy || !newSubtask.trim()}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">Add</button>
        </div>
      </div>

      {task.attachments?.length > 0 && (
        <div className="rounded-card border border-line bg-card p-4">
          <h2 className="mb-3 font-medium text-ink">Attachments</h2>
          <div className="space-y-2">
            {task.attachments.map((a) => (
              <a key={a.id} href={a.fileUrl} target="_blank" rel="noreferrer"
                className="flex items-center gap-2 text-sm text-brand-500 hover:underline">
                📎 {a.fileName}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
