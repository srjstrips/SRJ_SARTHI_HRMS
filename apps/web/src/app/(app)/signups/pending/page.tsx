"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Signup {
  id: number;
  name: string;
  username: string;
  email: string | null;
  role: string;
  createdAt: string;
  designation: string | null;
  department?: { id: number; name: string } | null;
  profile?: { contactNumber: string | null } | null;
}

type Scope = { canApprove: boolean; all: boolean; departments: { id: number; name: string }[] };

export default function PendingSignupsPage() {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [scope, setScope] = useState<Scope | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [data, sc] = await Promise.all([
        apiJson<Signup[]>("/signup/pending"),
        apiJson<Scope>("/signup/my-scope"),
      ]);
      setSignups(data ?? []);
      setScope(sc);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function approve(id: number) {
    setBusy(id);
    try {
      await apiJson(`/signup/${id}/approve`, { method: "POST" });
      setSignups((prev) => prev.filter((s) => s.id !== id));
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  async function confirmReject() {
    if (!rejectId) return;
    setBusy(rejectId);
    try {
      await apiJson(`/signup/${rejectId}/reject`, { method: "POST", body: JSON.stringify({ reason: rejectReason }) });
      setSignups((prev) => prev.filter((s) => s.id !== rejectId));
      setRejectId(null); setRejectReason("");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[1.25rem] font-semibold text-ink">Pending Signups</h1>
          <p className="text-base text-ink-muted mt-0.5">
            {!scope ? "New employee registration requests awaiting approval"
              : scope.all ? "You can approve sign-ups for all departments"
              : scope.canApprove ? `You approve sign-ups for: ${scope.departments.map((d) => d.name).join(", ")}`
              : "You are not set up to approve sign-ups"}
          </p>
        </div>
        <span className="rounded-full bg-yellow-100 px-3 py-1 text-base font-medium text-yellow-800">{signups.length} pending</span>
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : scope && !scope.canApprove ? (
        <div className="py-20 text-center text-ink-muted">Only Super admin and the approvers chosen by Super admin can approve sign-ups.</div>
      ) : signups.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No pending signups — all caught up!</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-base">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Name", "Username", "Phone", "Department", "Designation", "Requested On", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {signups.map((s) => (
                <tr key={s.id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{s.name}</div>
                    {s.email && <div className="text-base text-ink-muted">{s.email}</div>}
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{s.username}</td>
                  <td className="px-4 py-3 text-ink-secondary">{s.profile?.contactNumber ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-secondary">{s.department?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-secondary">{s.designation ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-secondary">{new Date(s.createdAt).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => approve(s.id)}
                        disabled={busy === s.id}
                        className="rounded-lg bg-green-500 px-3 py-1.5 text-base font-medium text-white hover:bg-green-600 disabled:opacity-50"
                      >
                        {busy === s.id ? "…" : "Approve"}
                      </button>
                      <button
                        onClick={() => { setRejectId(s.id); setRejectReason(""); }}
                        disabled={busy === s.id}
                        className="rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-base font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject modal */}
      {rejectId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-sm rounded-card bg-card p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-ink">Reject Signup</h2>
            <p className="text-base text-ink-muted">Optionally provide a reason (will be recorded).</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="Reason for rejection…"
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRejectId(null)} className="rounded-lg border border-line px-4 py-2 text-base text-ink-secondary hover:bg-surface-hover">Cancel</button>
              <button onClick={confirmReject} disabled={!!busy} className="rounded-lg bg-red-500 px-4 py-2 text-base font-medium text-white hover:bg-red-600 disabled:opacity-50">
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
