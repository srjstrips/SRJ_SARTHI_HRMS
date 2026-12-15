"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface Project {
  id: number; name: string; description: string; status: string;
  startDate: string; endDate: string; progress: number;
  owner: { name: string };
  members: { user: { id: number; name: string; role: string }; projectRole: string }[];
  updates: { id: number; content: string; progress: number; createdAt: string; author: { name: string } }[];
  decisions: { id: number; title: string; description: string; decidedBy: { name: string }; createdAt: string }[];
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<"updates" | "decisions" | "members">("updates");
  const [loading, setLoading] = useState(true);
  const [updateText, setUpdateText] = useState("");
  const [updateProgress, setUpdateProgress] = useState(0);
  const [postBusy, setPostBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<Project>(`/projects/${id}`);
      setProject(data);
      setUpdateProgress(data.progress ?? 0);
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [id]);

  async function postUpdate() {
    if (!updateText.trim()) return;
    setPostBusy(true);
    try {
      await apiJson(`/projects/${id}/updates`, { method: "POST", body: JSON.stringify({ content: updateText, progress: updateProgress }) });
      setUpdateText("");
      await load();
    } catch { /* ignore */ } finally { setPostBusy(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!project) return <div className="py-20 text-center text-ink-muted">Project not found</div>;

  return (
    <div className="p-6 space-y-4">
      <a href="/projects" className="text-sm text-ink-muted hover:text-ink">← Projects</a>

      <div className="rounded-card border border-line bg-card p-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-semibold text-ink">{project.name}</h1>
            <p className="mt-1 text-sm text-ink-secondary">{project.description}</p>
          </div>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700 capitalize">{project.status}</span>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-sm text-ink-muted mb-1">
            <span>Progress</span><span>{project.progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-surface overflow-hidden">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${project.progress}%` }} />
          </div>
        </div>
        <div className="mt-3 flex gap-6 text-sm text-ink-secondary">
          <span>Owner: {project.owner?.name}</span>
          {project.startDate && <span>Start: {new Date(project.startDate).toLocaleDateString()}</span>}
          {project.endDate && <span>End: {new Date(project.endDate).toLocaleDateString()}</span>}
        </div>
      </div>

      <div className="flex border-b border-line">
        {(["updates", "decisions", "members"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize ${tab === t ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "updates" && (
        <div className="space-y-4">
          <div className="rounded-card border border-line bg-card p-4 space-y-3">
            <textarea value={updateText} onChange={(e) => setUpdateText(e.target.value)} rows={3} placeholder="Post an update…"
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
            <div className="flex items-center gap-4">
              <label className="text-xs text-ink-muted">Progress: {updateProgress}%</label>
              <input type="range" min={0} max={100} value={updateProgress} onChange={(e) => setUpdateProgress(Number(e.target.value))} className="flex-1" />
              <button onClick={postUpdate} disabled={postBusy || !updateText.trim()}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">
                {postBusy ? "Posting…" : "Post"}
              </button>
            </div>
          </div>
          {project.updates.map((u) => (
            <div key={u.id} className="rounded-card border border-line bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-sm text-ink">{u.author?.name}</span>
                <div className="flex items-center gap-3 text-xs text-ink-muted">
                  <span>Progress: {u.progress}%</span>
                  <span>{new Date(u.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
              <p className="text-sm text-ink-secondary">{u.content}</p>
            </div>
          ))}
          {project.updates.length === 0 && <p className="text-center text-sm text-ink-muted py-10">No updates yet</p>}
        </div>
      )}

      {tab === "decisions" && (
        <div className="space-y-3">
          {project.decisions.map((d) => (
            <div key={d.id} className="rounded-card border border-line bg-card p-4">
              <div className="flex items-start justify-between">
                <h3 className="font-medium text-ink">{d.title}</h3>
                <span className="text-xs text-ink-muted">{new Date(d.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="mt-1 text-sm text-ink-secondary">{d.description}</p>
              <p className="mt-2 text-xs text-ink-muted">By {d.decidedBy?.name}</p>
            </div>
          ))}
          {project.decisions.length === 0 && <p className="text-center text-sm text-ink-muted py-10">No decisions recorded</p>}
        </div>
      )}

      {tab === "members" && (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Name", "Role in Project"].map((h) => <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {project.members.map((m, i) => (
                <tr key={i} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 text-ink">{m.user?.name}</td>
                  <td className="px-4 py-3 capitalize text-ink-secondary">{m.projectRole}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
