"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";
import { Badge, Button, Card, Input } from "@/components/ui";
import { toast } from "@/lib/toast";

type Status = "pending" | "in_progress" | "completed" | "cancelled";
interface Subtask { id: number; title: string; status: Status; completedAt: string | null }
interface Attachment { id: number; fileName: string }
interface Task {
  id: number; title: string; description: string | null; status: Status;
  priority: "low" | "medium" | "high"; taskType: string; reason: string | null;
  dueDate: string | null; createdAt: string; completedAt: string | null;
  assignedTo: { id: number; name: string }; assignedBy: { id: number; name: string };
  subtasks: Subtask[]; attachments: Attachment[];
}

const STATUS_LABEL: Record<Status, string> = {
  pending: "Pending", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled",
};
const statusTone = (s: Status) => s === "completed" ? "success" : s === "in_progress" ? "info" : s === "cancelled" ? "danger" : "neutral";
const priorityTone = (p: Task["priority"]) => p === "high" ? "danger" : p === "medium" ? "warning" : "neutral";
const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newSubtask, setNewSubtask] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setTask(await apiJson<Task>(`/tasks/${id}`)); setError(null); }
    catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { load(); }, [id]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); await load(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  const setStatus = (status: Status) =>
    run(() => apiJson(`/tasks/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }));
  const toggleSubtask = (s: Subtask) =>
    run(() => apiJson(`/tasks/subtasks/${s.id}/status`, {
      method: "PATCH", body: JSON.stringify({ status: s.status === "completed" ? "pending" : "completed" }),
    }));
  const addSubtask = () => {
    if (!newSubtask.trim()) return;
    run(async () => {
      await apiJson(`/tasks/${id}/subtasks`, { method: "POST", body: JSON.stringify({ title: newSubtask.trim() }) });
      setNewSubtask("");
    });
  };

  if (error) return <div className="py-20 text-center text-ink-muted">{error}</div>;
  if (!task) return <div className="py-20 text-center text-ink-muted">Loading…</div>;

  const open = task.status === "pending" || task.status === "in_progress";
  const done = task.subtasks.filter((s) => s.status === "completed").length;

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/tasks" className="text-[1.125rem] text-ink-muted hover:text-ink">← Tasks</Link>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-[1.5rem] font-semibold text-ink">{task.title}</h1>
          <div className="flex gap-2">
            <Badge tone={priorityTone(task.priority)} className="capitalize">{task.priority}</Badge>
            <Badge tone={statusTone(task.status)}>{STATUS_LABEL[task.status] ?? task.status}</Badge>
          </div>
        </div>

        {task.description
          ? <p className="whitespace-pre-wrap text-[1.125rem] text-ink-secondary">{task.description}</p>
          : <p className="text-[1.125rem] text-ink-muted">No description</p>}

        <div className="grid grid-cols-2 gap-4 text-[1.125rem] sm:grid-cols-3">
          {([
            ["Assigned to", task.assignedTo?.name],
            ["Assigned by", task.assignedBy?.name],
            ["Type", task.taskType?.replace(/_/g, " ")],
            ["Created", fmt(task.createdAt)],
            ["Due", fmt(task.dueDate)],
            ["Completed", fmt(task.completedAt)],
          ] as const).map(([label, value]) => (
            <div key={label}>
              <p className="text-[1.125rem] text-ink-muted">{label}</p>
              <p className="capitalize text-ink">{value || "—"}</p>
            </div>
          ))}
        </div>
        {task.reason && (
          <div className="text-[1.125rem]">
            <p className="text-[1.125rem] text-ink-muted">Reason</p>
            <p className="whitespace-pre-wrap text-ink">{task.reason}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {task.status === "pending" && <Button size="sm" disabled={busy} onClick={() => setStatus("in_progress")}>Start</Button>}
          {open && <Button size="sm" disabled={busy} onClick={() => setStatus("completed")}>Mark complete</Button>}
          {open && <Button size="sm" variant="secondary" disabled={busy} onClick={() => setStatus("cancelled")}>Cancel task</Button>}
          {!open && <Button size="sm" variant="secondary" disabled={busy} onClick={() => setStatus("in_progress")}>Reopen</Button>}
        </div>
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-medium text-ink">Subtasks ({done}/{task.subtasks.length})</h2>
        {task.subtasks.length === 0 && <p className="text-[1.125rem] text-ink-muted">No subtasks</p>}
        {task.subtasks.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={s.status === "completed"} disabled={busy}
              onChange={() => toggleSubtask(s)} className="h-4 w-4 accent-brand" />
            <span className={`text-[1.125rem] ${s.status === "completed" ? "text-ink-muted line-through" : "text-ink"}`}>{s.title}</span>
          </label>
        ))}
        <div className="flex gap-2 pt-1">
          <Input value={newSubtask} onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addSubtask()} placeholder="Add subtask…" />
          <Button size="sm" onClick={addSubtask} disabled={busy || !newSubtask.trim()}>Add</Button>
        </div>
      </Card>

      {task.attachments?.length > 0 && (
        <Card className="space-y-2 p-5">
          <h2 className="font-medium text-ink">Attachments</h2>
          {task.attachments.map((a) => <p key={a.id} className="text-[1.125rem] text-ink-secondary">📎 {a.fileName}</p>)}
        </Card>
      )}
    </div>
  );
}
