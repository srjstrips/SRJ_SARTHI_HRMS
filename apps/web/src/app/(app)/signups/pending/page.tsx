"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

interface Signup {
  id: number;
  name: string;
  username: string;
  email: string;
  role: string;
  createdAt: string;
}

export default function PendingSignupsPage() {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<Signup[]>("/auth/pending-signups");
      setSignups(data ?? []);
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function decide(id: number, approve: boolean) {
    setBusy(id);
    try {
      await apiJson(`/auth/signup/${id}/${approve ? "approve" : "reject"}`, { method: "POST" });
      setSignups((prev) => prev.filter((s) => s.id !== id));
    } catch { /* ignore */ } finally { setBusy(null); }
  }

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-semibold text-ink">Pending Signups</h1>
      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : signups.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No pending signups</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Name", "Username", "Email", "Role", "Requested On", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {signups.map((s) => (
                <tr key={s.id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 font-medium text-ink">{s.name}</td>
                  <td className="px-4 py-3 text-ink-secondary">{s.username}</td>
                  <td className="px-4 py-3 text-ink-secondary">{s.email}</td>
                  <td className="px-4 py-3 capitalize text-ink-secondary">{s.role}</td>
                  <td className="px-4 py-3 text-ink-secondary">{new Date(s.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => decide(s.id, true)}
                        disabled={busy === s.id}
                        className="rounded-lg bg-green-500 px-3 py-1 text-xs font-medium text-white hover:bg-green-600 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => decide(s.id, false)}
                        disabled={busy === s.id}
                        className="rounded-lg bg-red-500 px-3 py-1 text-xs font-medium text-white hover:bg-red-600 disabled:opacity-50"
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
    </div>
  );
}
