"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface Person { id: number; name: string }
interface Project {
  id: number; title: string; description: string | null; status: string;
  startDate: string | null; endDate: string | null;
  members: { userId: number; projectRole: string; user: Person }[];
  updates: { id: number; content: string; progress: number | null; createdAt: string; user: Person }[];
  decisions: { id: number; decision: string; createdAt: string; user: Person }[];
}

const STATUSES = ["planning", "in_progress", "on_hold", "completed", "cancelled"];
const label = (s: string) => s.replace("_", " ");

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<"updates" | "decisions" | "members">("updates");
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [me, setMe] = useState<{ id: number; role: string } | null>(null);

  async function load() {
    try { setProject(await apiJson<Project>(`/projects/${id}`)); }
    catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }
  useEffect(() => {
    load();
    apiJson<{ id: number; role: string }>("/users/me").then(setMe).catch(() => {});
  }, [id]);

  async function post() {
    if (!text.trim()) return;
    setBusy(true); setErr(null);
    try {
      if (tab === "decisions") {
        await apiJson(`/projects/${id}/decisions`, { method: "POST", body: JSON.stringify({ decision: text.trim() }) });
      } else {
        await apiJson(`/projects/${id}/updates`, { method: "POST", body: JSON.stringify({ content: text.trim(), progress }) });
      }
      setText("");
      await load();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function setStatus(status: string) {
    setErr(null);
    try { await apiJson(`/projects/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (e) { setErr((e as Error).message); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!project) return <div className="py-20 text-center text-ink-muted">{err ?? "Project not found"}</div>;

  const isLead = !!me && (["super_admin", "director"].includes(me.role) ||
    project.members.some((m) => m.userId === me.id && m.projectRole === "lead"));
  const latest = project.updates.find((u) => u.progress != null)?.progress ?? 0;

  return (
    <div className="p-6 space-y-4">
      <a href="/projects" className="text-[1.125rem] text-ink-muted hover:text-ink">← Projects</a>

      <div className="rounded-card border border-line bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[1.5rem] font-semibold text-ink">{project.title}</h1>
            {project.description && <p className="mt-1 text-[1.125rem] text-ink-secondary">{project.description}</p>}
          </div>
          {isLead ? (
            <select value={project.status} onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-[1.125rem] capitalize">
              {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          ) : (
            <span className="rounded-full bg-brand-50 px-3 py-1 text-[1.125rem] font-medium text-brand-700 capitalize">{label(project.status)}</span>
          )}
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-[1.125rem] text-ink-muted mb-1"><span>Progress (latest update)</span><span>{latest}%</span></div>
          <div className="h-2 rounded-full bg-surface overflow-hidden">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, latest)}%` }} />
          </div>
        </div>
        <div className="mt-3 flex gap-6 text-[1.125rem] text-ink-secondary">
          <span>Lead: {project.members.find((m) => m.projectRole === "lead")?.user.name ?? "—"}</span>
          {project.startDate && <span>Start: {new Date(project.startDate).toLocaleDateString()}</span>}
          {project.endDate && <span>End: {new Date(project.endDate).toLocaleDateString()}</span>}
        </div>
      </div>

      <div className="flex border-b border-line">
        {(["updates", "decisions", "members"] as const).map((t) => (
          <button key={t} onClick={() => { setTab(t); setErr(null); }}
            className={`px-4 py-2 text-[1.125rem] font-medium capitalize ${tab === t ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
            {t}
          </button>
        ))}
      </div>
      {err && <p className="text-[1.125rem] text-red-500">{err}</p>}

      {tab !== "members" && (
        <div className="rounded-card border border-line bg-card p-4 space-y-3">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3}
            placeholder={tab === "updates" ? "Post an update…" : "Record a decision…"}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <div className="flex items-center gap-4">
            {tab === "updates" && (
              <>
                <label className="text-[1.125rem] text-ink-muted">Progress: {progress}%</label>
                <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="flex-1" />
              </>
            )}
            <button onClick={post} disabled={busy || !text.trim()}
              className="ml-auto rounded-lg bg-brand-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-brand-600 disabled:opacity-50">
              {busy ? "Posting…" : "Post"}
            </button>
          </div>
        </div>
      )}

      {tab === "updates" && (
        <div className="space-y-3">
          {project.updates.map((u) => (
            <div key={u.id} className="rounded-card border border-line bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-[1.125rem] text-ink">{u.user?.name}</span>
                <span className="text-[1.125rem] text-ink-muted">{u.progress != null ? `${u.progress}% · ` : ""}{new Date(u.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{u.content}</p>
            </div>
          ))}
          {project.updates.length === 0 && <p className="text-center text-[1.125rem] text-ink-muted py-10">No updates yet</p>}
        </div>
      )}

      {tab === "decisions" && (
        <div className="space-y-3">
          {project.decisions.map((d) => (
            <div key={d.id} className="rounded-card border border-line bg-card p-4">
              <p className="text-[1.125rem] text-ink whitespace-pre-wrap">{d.decision}</p>
              <p className="mt-2 text-[1.125rem] text-ink-muted">By {d.user?.name} · {new Date(d.createdAt).toLocaleDateString()}</p>
            </div>
          ))}
          {project.decisions.length === 0 && <p className="text-center text-[1.125rem] text-ink-muted py-10">No decisions recorded</p>}
        </div>
      )}

      {tab === "members" && (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-[1.125rem]">
            <thead className="border-b border-line bg-surface">
              <tr>{["Name", "Role in Project"].map((h) => <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {project.members.map((m) => (
                <tr key={m.userId} className="hover:bg-surface-hover">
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
