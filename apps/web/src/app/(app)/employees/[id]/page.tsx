"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface ChangeLog {
  id: number;
  field: string;
  oldValue: string;
  newValue: string;
  changedBy: { name: string };
  createdAt: string;
}

interface EmployeeDetail {
  id: number;
  username: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  department?: { name: string };
  designation?: { name: string };
  profile?: {
    contactNumber: string;
    address: string;
    dateOfBirth: string;
    dateOfJoining: string;
    emergencyContact: string;
    aadharNumber: string;
    panNumber: string;
    bankAccountNumber: string;
    ifscCode: string;
    profilePicUrl: string;
  };
}

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [emp, setEmp] = useState<EmployeeDetail | null>(null);
  const [logs, setLogs] = useState<ChangeLog[]>([]);
  const [tab, setTab] = useState<"profile" | "history" | "reset">("profile");
  const [loading, setLoading] = useState(true);
  const [newPwd, setNewPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdBusy, setPwdBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [empData, logData] = await Promise.all([
          apiJson<EmployeeDetail>(`/users/${id}`),
          apiJson<ChangeLog[]>(`/users/${id}/change-history`),
        ]);
        setEmp(empData);
        setLogs(logData ?? []);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [id]);

  async function resetPassword() {
    if (!newPwd.trim()) return;
    setPwdBusy(true); setPwdMsg(null);
    try {
      await apiJson(`/users/${id}/reset-password`, { method: "POST", body: JSON.stringify({ newPassword: newPwd }) });
      setPwdMsg("Password reset successfully");
      setNewPwd("");
    } catch (e) { setPwdMsg((e as Error).message); } finally { setPwdBusy(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!emp) return <div className="py-20 text-center text-ink-muted">Employee not found</div>;

  const p = emp.profile;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center gap-4">
        <a href="/employees" className="text-sm text-ink-muted hover:text-ink">← Employees</a>
      </div>

      <div className="flex items-center gap-4">
        {p?.profilePicUrl ? (
          <img src={p.profilePicUrl} alt={emp.name} className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-100 text-2xl font-bold text-brand-600">
            {emp.name[0]?.toUpperCase()}
          </div>
        )}
        <div>
          <h1 className="text-xl font-semibold text-ink">{emp.name}</h1>
          <p className="text-sm text-ink-secondary">@{emp.username} · <span className="capitalize">{emp.role}</span></p>
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${emp.isActive ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
            {emp.isActive ? "Active" : "Inactive"}
          </span>
        </div>
      </div>

      <div className="flex border-b border-line">
        {(["profile", "history", "reset"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize ${tab === t ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}
          >
            {t === "reset" ? "Reset Password" : t}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <div className="grid grid-cols-2 gap-4 rounded-card border border-line bg-card p-6">
          {[
            ["Email", emp.email],
            ["Department", emp.department?.name],
            ["Designation", emp.designation?.name],
            ["Phone", p?.contactNumber],
            ["Date of Birth", p?.dateOfBirth ? new Date(p.dateOfBirth).toLocaleDateString() : undefined],
            ["Date of Joining", p?.dateOfJoining ? new Date(p.dateOfJoining).toLocaleDateString() : undefined],
            ["Address", p?.address],
            ["Emergency Contact", p?.emergencyContact],
            ["Aadhar Number", p?.aadharNumber],
            ["PAN Number", p?.panNumber],
            ["Bank Account", p?.bankAccountNumber],
            ["IFSC Code", p?.ifscCode],
          ].map(([label, value]) => (
            <div key={label as string}>
              <p className="text-xs font-medium text-ink-muted">{label}</p>
              <p className="text-sm text-ink">{value ?? "—"}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "history" && (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          {logs.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">No changes recorded</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-surface">
                <tr>
                  {["Date", "Field", "Old Value", "New Value", "Changed By"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-hover">
                    <td className="px-4 py-3 text-ink-secondary">{new Date(log.createdAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3 font-medium text-ink capitalize">{log.field}</td>
                    <td className="px-4 py-3 text-red-500">{log.oldValue ?? "—"}</td>
                    <td className="px-4 py-3 text-green-600">{log.newValue ?? "—"}</td>
                    <td className="px-4 py-3 text-ink-secondary">{log.changedBy?.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === "reset" && (
        <div className="max-w-sm rounded-card border border-line bg-card p-6 space-y-3">
          <h3 className="font-medium text-ink">Reset Password</h3>
          <input
            type="password"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="New password"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {pwdMsg && <p className="text-xs text-ink-secondary">{pwdMsg}</p>}
          <button
            onClick={resetPassword}
            disabled={pwdBusy || !newPwd.trim()}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {pwdBusy ? "Resetting…" : "Reset Password"}
          </button>
        </div>
      )}
    </div>
  );
}
