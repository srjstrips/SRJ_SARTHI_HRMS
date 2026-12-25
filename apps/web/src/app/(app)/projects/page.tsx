"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Project {
  id: number;
  title: string;
  description: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
  members: { userId: number; projectRole: string; user: { id: number; name: string } }[];
  _count?: { updates: number };
}

const STATUS_COLORS: Record<string, string> = {
  planning: "bg-surface text-ink-secondary",
  in_progress: "bg-green-50 text-green-700",
  completed: "bg-blue-50 text-blue-700",
  on_hold: "bg-yellow-50 text-yellow-700",
  cancelled: "bg-red-50 text-red-600",
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [canCreate, setCanCreate] = useState(false);
  useEffect(() => { setCanCreate(["super_admin", "director", "hr", "hod"].includes(localStorage.getItem("role") ?? "")); }, []);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<Project[]>("/projects");
      setProjects(data ?? []);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[1.25rem] font-semibold text-ink">Projects</h1>
        {canCreate && (
          <button onClick={() => setShowAdd(true)} className="rounded-lg bg-brand-500 px-4 py-2 text-base font-medium text-white hover:bg-brand-600">
            + New Project
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : projects.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No projects yet</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <a key={p.id} href={`/projects/${p.id}`} className="block rounded-card border border-line bg-card p-5 hover:border-brand-300 transition-colors">
              <div className="flex items-start justify-between">
                <h2 className="font-semibold text-ink">{p.title}</h2>
                <span className={`rounded-full px-2 py-0.5 text-base font-medium capitalize ${STATUS_COLORS[p.status] ?? "bg-surface text-ink-secondary"}`}>{p.status.replace("_", " ")}</span>
              </div>
              <p className="mt-1 text-base text-ink-secondary line-clamp-2">{p.description}</p>
              <div className="mt-3 flex items-center justify-between text-base text-ink-muted">
                <span>{p.members.find((m) => m.projectRole === "lead")?.user.name ?? "—"}</span>
                <span>{p.members.length} members · {p._count?.updates ?? 0} updates</span>
              </div>
            </a>
          ))}
        </div>
      )}

      {showAdd && <AddProjectModal onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddProjectModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ title: "", description: "", startDate: "", endDate: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (!form.title.trim()) { setErr("Project title is required"); setBusy(false); return; }
      await apiJson("/projects", { method: "POST", body: JSON.stringify(form) });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-card bg-card p-6 shadow-xl">
        <h2 className="mb-4 text-base font-semibold text-ink">New Project</h2>
        <form onSubmit={submit} className="space-y-3">
          {[
            { label: "Project Title", key: "title", type: "text" },
            { label: "Start Date", key: "startDate", type: "date" },
            { label: "End Date", key: "endDate", type: "date" },
          ].map(({ label, key, type }) => (
            <div key={key}>
              <label className="mb-1 block text-base font-medium text-ink-secondary">{label}</label>
              <input type={type} value={(form as never)[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          ))}
          <div>
            <label className="mb-1 block text-base font-medium text-ink-secondary">Description</label>
            <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={3}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          {err && <p className="text-base text-red-500">{err}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-base text-ink-secondary hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-lg bg-brand-500 px-4 py-2 text-base font-medium text-white hover:bg-brand-600 disabled:opacity-50">
              {busy ? "Creating…" : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
