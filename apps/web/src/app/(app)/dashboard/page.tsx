"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/api";
import { Button, Kpi, Card, Input, Select, StatusDot, EmptyState, Badge } from "@/components/ui";
import { TasksIcon, ChecklistIcon, KraIcon, ComplaintIcon, SearchIcon, PlusIcon, InboxIcon } from "@/components/icons";

type Stats = { myOpen: number; overdue: number; doneThisWeek: number };
type Task = {
  id: number;
  title: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
  priority: "low" | "medium" | "high";
  dueDate: string | null;
  assignedTo: { id: number; name: string };
};

export default function Dashboard() {
  const router = useRouter();
  const [name, setName] = useState<string>("");
  const [stats, setStats] = useState<Stats>({ myOpen: 0, overdue: 0, doneThisWeek: 0 });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      router.replace("/login");
      return;
    }
    setName(localStorage.getItem("userName") ?? "");
    apiJson<Stats>("/tasks/stats").then(setStats).catch(() => {});
    apiJson<Task[]>("/tasks?scope=mine").then(setTasks).catch(() => {});
  }, [router]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  })();

  const filtered = tasks.filter((t) => {
    if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (status && t.status !== status) return false;
    if (priority && t.priority !== priority) return false;
    return true;
  });

  const totalMine = tasks.length;
  const completed = tasks.filter((t) => t.status === "completed").length;
  const inProgress = tasks.filter((t) => t.status === "in_progress").length;
  const pending = tasks.filter((t) => t.status === "pending").length;

  const buckets = {
    pending: filtered.filter((t) => t.status === "pending"),
    in_progress: filtered.filter((t) => t.status === "in_progress"),
    completed: filtered.filter((t) => t.status === "completed"),
  };

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h1 className="font-display text-h1 text-ink">
          {greeting}, {name || "there"}
        </h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          Your workplace, tasks and updates in one place.
        </p>
      </div>

      {/* KPI grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total Tasks" value={totalMine} icon={<TasksIcon size={20} />} viewHref="/tasks" />
        <Kpi label="Completed" value={completed} icon={<ChecklistIcon size={20} />} viewHref="/tasks" />
        <Kpi label="In Progress" value={inProgress} icon={<KraIcon size={20} />} viewHref="/tasks" />
        <Kpi label="Pending" value={pending} icon={<ComplaintIcon size={20} />} viewHref="/tasks" />
      </div>

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <SearchIcon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="pl-9"
          />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="min-w-[160px]">
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
        </Select>
        <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="min-w-[160px]">
          <option value="">All Priorities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </Select>
        <Select className="min-w-[160px]">
          <option>All Source</option>
        </Select>
        <Button onClick={() => router.push("/tasks")}>
          <PlusIcon size={16} /> Create Task
        </Button>
      </div>

      {/* 3-column task board */}
      <div className="grid gap-4 lg:grid-cols-3">
        <TaskColumn title="Pending" count={buckets.pending.length} items={buckets.pending} />
        <TaskColumn title="In Progress" count={buckets.in_progress.length} items={buckets.in_progress} />
        <TaskColumn title="Completed" count={buckets.completed.length} items={buckets.completed} />
      </div>
    </div>
  );
}

function TaskColumn({ title, count, items }: { title: string; count: number; items: Task[] }) {
  return (
    <Card className="flex min-h-[300px] flex-col">
      <div className="flex items-center justify-between border-b border-divider px-5 py-3">
        <div className="flex items-center gap-2">
          <StatusDot tone="brand" />
          <span className="font-display text-[16px] font-medium text-ink">{title}</span>
        </div>
        <Badge tone="neutral">{count}</Badge>
      </div>
      <div className="flex-1 p-5">
        {items.length === 0 ? (
          <EmptyState
            icon={<InboxIcon size={38} />}
            title={`No ${title.toLowerCase()} tasks`}
            hint={title === "Completed" ? "Great work!" : title === "In Progress" ? "Keep going!" : "You're all caught up!"}
          />
        ) : (
          <ul className="space-y-2">
            {items.map((t) => (
              <li key={t.id} className="rounded-lg border border-divider bg-white px-3 py-2.5">
                <div className="text-[14px] font-medium text-ink">{t.title}</div>
                <div className="mt-1 flex items-center gap-2 text-[12px] text-ink-muted">
                  <span className="capitalize">{t.priority}</span>
                  {t.dueDate && <span>· Due {new Date(t.dueDate).toLocaleDateString()}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
