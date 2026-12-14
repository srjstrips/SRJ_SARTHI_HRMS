"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

type Balance = { casual: string; sick: string; earned: string; year: number };
type LeaveApp = {
  id: number;
  type: "casual" | "sick" | "earned" | "unpaid";
  startDate: string;
  endDate: string;
  days: string;
  reason: string;
  status: "pending" | "hod_approved" | "approved" | "rejected" | "cancelled";
  hodRemark?: string | null;
  hrRemark?: string | null;
  user?: { id: number; name: string };
};

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  hod_approved: "bg-blue-100 text-blue-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  cancelled: "bg-slate-200 text-slate-700",
};

export default function LeavePage() {
  const [role, setRole] = useState<string | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [mine, setMine] = useState<LeaveApp[]>([]);
  const [hodQueue, setHodQueue] = useState<LeaveApp[]>([]);
  const [hrQueue, setHrQueue] = useState<LeaveApp[]>([]);
  const [showApply, setShowApply] = useState(false);

  async function load() {
    const [b, m] = await Promise.all([
      apiJson<Balance>("/leave/balance"),
      apiJson<LeaveApp[]>("/leave/me"),
    ]);
    setBalance(b);
    setMine(m);
    const r = localStorage.getItem("role");
    if (r === "hod" || r === "super_admin") {
      apiJson<LeaveApp[]>("/leave/pending/hod").then(setHodQueue).catch(() => {});
    }
    if (r === "hr" || r === "super_admin") {
      apiJson<LeaveApp[]>("/leave/pending/hr").then(setHrQueue).catch(() => {});
    }
  }

  useEffect(() => {
    setRole(localStorage.getItem("role"));
    load().catch((e) => alert(e.message));
  }, []);

  async function decide(id: number, who: "hod" | "hr", decision: "approve" | "reject") {
    const remark =
      decision === "reject" ? prompt("Reason?") ?? "" : undefined;
    try {
      await apiJson(`/leave/${id}/${who}-decide`, {
        method: "POST",
        body: JSON.stringify({ decision, remark }),
      });
      await load();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async function cancel(id: number) {
    if (!confirm("Cancel this request?")) return;
    try {
      await apiJson(`/leave/${id}/cancel`, { method: "POST" });
      await load();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Leave</h1>
        <button onClick={() => setShowApply(true)} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
          + Apply
        </button>
      </div>

      {balance && (
        <div className="mt-6 grid grid-cols-3 gap-3">
          <Bal label="Casual" value={balance.casual} />
          <Bal label="Sick" value={balance.sick} />
          <Bal label="Earned" value={balance.earned} />
        </div>
      )}

      <section className="mt-8">
        <h2 className="font-semibold">My applications</h2>
        <List items={mine} onCancel={cancel} />
      </section>

      {(role === "hod" || role === "super_admin") && (
        <section className="mt-8">
          <h2 className="font-semibold">Pending — HOD review</h2>
          <List
            items={hodQueue}
            action={(id) => (
              <>
                <button onClick={() => decide(id, "hod", "approve")} className="mr-2 rounded bg-emerald-600 px-2 py-1 text-xs text-white">Approve</button>
                <button onClick={() => decide(id, "hod", "reject")} className="rounded border border-red-500 px-2 py-1 text-xs text-red-600">Reject</button>
              </>
            )}
          />
        </section>
      )}

      {(role === "hr" || role === "super_admin") && (
        <section className="mt-8">
          <h2 className="font-semibold">Pending — HR final</h2>
          <List
            items={hrQueue}
            action={(id) => (
              <>
                <button onClick={() => decide(id, "hr", "approve")} className="mr-2 rounded bg-emerald-600 px-2 py-1 text-xs text-white">Approve</button>
                <button onClick={() => decide(id, "hr", "reject")} className="rounded border border-red-500 px-2 py-1 text-xs text-red-600">Reject</button>
              </>
            )}
          />
        </section>
      )}

      {showApply && <ApplyModal onClose={() => setShowApply(false)} onDone={load} />}
    </main>
  );
}

function Bal({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-200 p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{Number(value)}</div>
    </div>
  );
}

function List({
  items,
  action,
  onCancel,
}: {
  items: LeaveApp[];
  action?: (id: number) => React.ReactNode;
  onCancel?: (id: number) => void;
}) {
  if (items.length === 0) return <p className="mt-2 text-sm text-slate-500">None.</p>;
  return (
    <div className="mt-2 overflow-hidden rounded border border-slate-200">
      <table className="w-full text-sm">
        <thead className="bg-slate-100">
          <tr>
            {action && <th className="px-3 py-2 text-left">User</th>}
            <th className="px-3 py-2 text-left">Type</th>
            <th className="px-3 py-2 text-left">From</th>
            <th className="px-3 py-2 text-left">To</th>
            <th className="px-3 py-2 text-right">Days</th>
            <th className="px-3 py-2 text-left">Reason</th>
            <th className="px-3 py-2 text-left">Status</th>
            <th className="px-3 py-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id} className="border-t border-slate-200">
              {action && <td className="px-3 py-2">{a.user?.name ?? "—"}</td>}
              <td className="px-3 py-2">{a.type}</td>
              <td className="px-3 py-2">{new Date(a.startDate).toLocaleDateString()}</td>
              <td className="px-3 py-2">{new Date(a.endDate).toLocaleDateString()}</td>
              <td className="px-3 py-2 text-right">{Number(a.days)}</td>
              <td className="px-3 py-2">{a.reason}</td>
              <td className="px-3 py-2">
                <span className={`rounded px-2 py-0.5 text-xs ${STATUS_BADGE[a.status]}`}>
                  {a.status}
                </span>
              </td>
              <td className="px-3 py-2 text-right">
                {action?.(a.id)}
                {onCancel && ["pending", "hod_approved"].includes(a.status) && (
                  <button onClick={() => onCancel(a.id)} className="text-xs text-slate-600 underline">
                    Cancel
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ApplyModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({
    type: "casual" as "casual" | "sick" | "earned" | "unpaid",
    startDate: "",
    endDate: "",
    reason: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!form.startDate || !form.endDate || form.reason.trim().length < 3) {
      setErr("Dates and reason required");
      return;
    }
    setBusy(true);
    try {
      await apiJson("/leave/apply", { method: "POST", body: JSON.stringify(form) });
      onClose();
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded bg-white p-6">
        <h2 className="text-lg font-semibold">Apply for leave</h2>
        <div className="mt-4 space-y-3">
          <select className="w-full rounded border px-3 py-2" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as typeof form.type })}>
            <option value="casual">Casual</option>
            <option value="sick">Sick</option>
            <option value="earned">Earned</option>
            <option value="unpaid">Unpaid</option>
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" className="rounded border px-3 py-2" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            <input type="date" className="rounded border px-3 py-2" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </div>
          <textarea className="w-full rounded border px-3 py-2" rows={4} placeholder="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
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
