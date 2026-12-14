"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

type Notice = {
  id: number;
  title: string;
  content: string;
  targetRole: string | null;
  targetDeptId: number | null;
  expiresAt: string | null;
  createdAt: string;
  user: { id: number; name: string; role: string };
};

const CAN_POST = ["super_admin", "director", "hr", "hod"];
const CAN_EDIT_ANY = ["super_admin", "director", "hr"];
const ROLE_OPTIONS = ["employee", "hod", "hr", "director", "super_admin"];

export default function NoticesPage() {
  const [role, setRole] = useState<string | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);

  async function load() {
    const data = await apiJson<Notice[]>("/notices");
    setNotices(data);
  }

  useEffect(() => {
    setRole(localStorage.getItem("role"));
    apiJson<{ id: number }>("/users/me").then((u) => setUserId(u.id)).catch(() => {});
    load().catch((e) => alert(e.message));
  }, []);

  async function remove(id: number) {
    if (!confirm("Delete this notice?")) return;
    try {
      await apiJson(`/notices/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Notice board</h1>
        {role && CAN_POST.includes(role) && (
          <button onClick={() => setShowNew(true)} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            + Post notice
          </button>
        )}
      </div>

      {notices.length === 0 ? (
        <p className="mt-6 text-slate-500">No notices.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {notices.map((n) => {
            const canEdit = userId === n.user.id || (role && CAN_EDIT_ANY.includes(role));
            return (
              <li key={n.id} className="rounded border border-slate-200 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="font-semibold">{n.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      By {n.user.name} ({n.user.role}) ·{" "}
                      {new Date(n.createdAt).toLocaleString()}
                      {n.expiresAt && <> · expires {new Date(n.expiresAt).toLocaleDateString()}</>}
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs">
                    {n.targetRole && (
                      <span className="rounded bg-indigo-100 px-2 py-0.5 text-indigo-800">
                        → {n.targetRole}
                      </span>
                    )}
                    {n.targetDeptId && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">
                        dept #{n.targetDeptId}
                      </span>
                    )}
                    {canEdit && (
                      <button onClick={() => remove(n.id)} className="text-red-600 underline">
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm">{n.content}</p>
              </li>
            );
          })}
        </ul>
      )}

      {showNew && <NewNoticeModal onClose={() => setShowNew(false)} onCreated={load} />}
    </main>
  );
}

function NewNoticeModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    title: "",
    content: "",
    targetRole: "",
    targetDeptId: "",
    expiresAt: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!form.title.trim() || !form.content.trim()) {
      setErr("Title and content required");
      return;
    }
    setBusy(true);
    try {
      await apiJson("/notices", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          content: form.content,
          targetRole: form.targetRole || undefined,
          targetDeptId: form.targetDeptId ? Number(form.targetDeptId) : undefined,
          expiresAt: form.expiresAt || undefined,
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
      <div className="w-full max-w-lg rounded bg-white p-6">
        <h2 className="text-lg font-semibold">New notice</h2>
        <div className="mt-4 space-y-3">
          <input className="w-full rounded border px-3 py-2" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="w-full rounded border px-3 py-2" rows={6} placeholder="Content" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <select className="rounded border px-3 py-2" value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })}>
              <option value="">Target: all roles</option>
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <input type="number" className="rounded border px-3 py-2" placeholder="Target dept ID (optional)" value={form.targetDeptId} onChange={(e) => setForm({ ...form, targetDeptId: e.target.value })} />
          </div>
          <input type="date" className="w-full rounded border px-3 py-2" placeholder="Expires" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded border px-4 py-2 text-sm">Cancel</button>
          <button onClick={submit} disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            {busy ? "Posting…" : "Post"}
          </button>
        </div>
      </div>
    </div>
  );
}
