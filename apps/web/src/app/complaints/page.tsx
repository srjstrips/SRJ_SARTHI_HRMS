"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

type Complaint = {
  id: number;
  title: string;
  description: string;
  status: "open" | "in_review" | "resolved" | "closed";
  isAnonymous: boolean;
  createdAt: string;
  user: { id: number; name: string; departmentId: number | null };
};

const STATUS_BADGE: Record<string, string> = {
  open: "bg-amber-100 text-amber-800",
  in_review: "bg-blue-100 text-blue-800",
  resolved: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-200 text-slate-700",
};

const CAN_RESOLVE = ["super_admin", "director", "hr", "hod"];
const NEXT_STATUS: Record<string, Complaint["status"][]> = {
  open: ["in_review", "closed"],
  in_review: ["resolved", "closed"],
  resolved: ["closed"],
  closed: [],
};

export default function ComplaintsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [list, setList] = useState<Complaint[]>([]);
  const [showNew, setShowNew] = useState(false);

  async function load() {
    const data = await apiJson<Complaint[]>("/complaints");
    setList(data);
  }

  useEffect(() => {
    setRole(localStorage.getItem("role"));
    load().catch((e) => alert(e.message));
  }, []);

  async function setStatus(id: number, status: Complaint["status"]) {
    try {
      await apiJson(`/complaints/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Complaints</h1>
        <button onClick={() => setShowNew(true)} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
          + Raise complaint
        </button>
      </div>

      {list.length === 0 ? (
        <p className="mt-6 text-slate-500">No complaints visible to you.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {list.map((c) => (
            <li key={c.id} className="rounded border border-slate-200 p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-semibold">{c.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    By {c.isAnonymous ? "Anonymous" : c.user.name} ·{" "}
                    {new Date(c.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs ${STATUS_BADGE[c.status]}`}>
                  {c.status}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{c.description}</p>

              {role && CAN_RESOLVE.includes(role) && NEXT_STATUS[c.status].length > 0 && (
                <div className="mt-3 flex gap-2">
                  {NEXT_STATUS[c.status].map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatus(c.id, s)}
                      className="rounded border px-3 py-1 text-xs hover:bg-slate-100"
                    >
                      Mark {s.replace("_", " ")}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {showNew && <NewComplaintModal onClose={() => setShowNew(false)} onCreated={load} />}
    </main>
  );
}

function NewComplaintModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({ title: "", description: "", isAnonymous: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (form.title.trim().length < 3 || form.description.trim().length < 10) {
      setErr("Title ≥ 3 chars and description ≥ 10 chars");
      return;
    }
    setBusy(true);
    try {
      await apiJson("/complaints", {
        method: "POST",
        body: JSON.stringify(form),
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
        <h2 className="text-lg font-semibold">Raise a complaint</h2>
        <div className="mt-4 space-y-3">
          <input className="w-full rounded border px-3 py-2" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="w-full rounded border px-3 py-2" rows={6} placeholder="Describe the issue" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isAnonymous} onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })} />
            Submit anonymously (your name is hidden from reviewers)
          </label>
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded border px-4 py-2 text-sm">Cancel</button>
          <button onClick={submit} disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            {busy ? "Submitting…" : "Submit"}
          </button>
        </div>
      </div>
    </div>
  );
}
