"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface ChangeLog {
  id: number; field: string; oldValue: string; newValue: string;
  changedBy: { name: string }; createdAt: string;
}
interface EmployeeDetail {
  id: number; username: string; name: string; email: string;
  role: string; isActive: boolean; createdAt: string;
  department?: { id: number; name: string };
  designation?: { id: number; name: string };
  profile?: {
    contactNumber: string; address: string; dateOfBirth: string;
    dateOfJoining: string; emergencyContact: string; aadharNumber: string;
    panNumber: string; bankAccountNumber: string; ifscCode: string; profilePicUrl: string;
  };
}
interface MasterItem { id: number; name: string }

const ROLES = ["super_admin", "director", "hr", "hod", "sub_hod", "employee"];

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [emp, setEmp] = useState<EmployeeDetail | null>(null);
  const [logs, setLogs] = useState<ChangeLog[]>([]);
  const [tab, setTab] = useState<"profile" | "edit" | "history" | "reset">("profile");
  const [loading, setLoading] = useState(true);
  const [newPwd, setNewPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [departments, setDepartments] = useState<MasterItem[]>([]);
  const [designations, setDesignations] = useState<MasterItem[]>([]);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [editBusy, setEditBusy] = useState(false);
  const [editMsg, setEditMsg] = useState<string | null>(null);

  async function loadEmployee() {
    setLoading(true);
    try {
      const [empData, logData] = await Promise.all([
        apiJson<EmployeeDetail>(`/users/${id}`),
        apiJson<ChangeLog[]>(`/users/${id}/change-history`),
      ]);
      setEmp(empData);
      setLogs(logData ?? []);
      setEditForm({
        name: empData.name ?? "",
        email: empData.email ?? "",
        role: empData.role ?? "employee",
        departmentId: String(empData.department?.id ?? ""),
        designationId: String(empData.designation?.id ?? ""),
        contactNumber: empData.profile?.contactNumber ?? "",
        address: empData.profile?.address ?? "",
        dateOfJoining: empData.profile?.dateOfJoining?.slice(0, 10) ?? "",
        dateOfBirth: empData.profile?.dateOfBirth?.slice(0, 10) ?? "",
        emergencyContact: empData.profile?.emergencyContact ?? "",
        aadharNumber: empData.profile?.aadharNumber ?? "",
        panNumber: empData.profile?.panNumber ?? "",
        bankAccountNumber: empData.profile?.bankAccountNumber ?? "",
        ifscCode: empData.profile?.ifscCode ?? "",
      });
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  useEffect(() => {
    loadEmployee();
    apiJson<{ items: MasterItem[] }>("/masters/departments").then((r) => setDepartments(r.items ?? r as unknown as MasterItem[])).catch(() => {});
    apiJson<MasterItem[]>("/masters/designations").then((r) => setDesignations(Array.isArray(r) ? r : [])).catch(() => {});
  }, [id]);

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    setEditBusy(true); setEditMsg(null);
    try {
      const payload: Record<string, unknown> = {
        name: editForm.name,
        email: editForm.email,
        role: editForm.role,
        profile: {
          contactNumber: editForm.contactNumber,
          address: editForm.address,
          dateOfJoining: editForm.dateOfJoining || undefined,
          dateOfBirth: editForm.dateOfBirth || undefined,
          emergencyContact: editForm.emergencyContact,
          aadharNumber: editForm.aadharNumber,
          panNumber: editForm.panNumber,
          bankAccountNumber: editForm.bankAccountNumber,
          ifscCode: editForm.ifscCode,
        },
      };
      if (editForm.departmentId) payload.departmentId = Number(editForm.departmentId);
      if (editForm.designationId) payload.designationId = Number(editForm.designationId);
      await apiJson(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      setEditMsg("Saved successfully");
      await loadEmployee();
    } catch (e) { setEditMsg((e as Error).message); } finally { setEditBusy(false); }
  }

  async function resetPassword() {
    if (!newPwd.trim()) return;
    setPwdBusy(true); setPwdMsg(null);
    try {
      await apiJson(`/users/${id}/reset-password`, { method: "POST", body: JSON.stringify({ newPassword: newPwd }) });
      setPwdMsg("Password reset successfully");
      setNewPwd("");
    } catch (e) { setPwdMsg((e as Error).message); } finally { setPwdBusy(false); }
  }

  async function toggleActive() {
    if (!emp) return;
    try {
      await apiJson(`/users/${id}/deactivate`, { method: "POST" });
      setEmp((e) => e ? { ...e, isActive: !e.isActive } : e);
    } catch { /* ignore */ }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!emp) return <div className="py-20 text-center text-ink-muted">Employee not found</div>;

  const p = emp.profile;

  return (
    <div className="p-6 space-y-4 max-w-4xl">
      <a href="/employees" className="text-sm text-ink-muted hover:text-ink">← Employees</a>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          {p?.profilePicUrl ? (
            <img src={p.profilePicUrl} alt={emp.name} className="h-16 w-16 rounded-full object-cover border border-line" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-100 text-2xl font-bold text-brand-600">
              {emp.name[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-xl font-semibold text-ink">{emp.name}</h1>
            <p className="text-sm text-ink-secondary">@{emp.username} · <span className="capitalize">{emp.role.replace("_", " ")}</span></p>
            <div className="mt-1 flex gap-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${emp.isActive ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                {emp.isActive ? "Active" : "Inactive"}
              </span>
              {emp.department && <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-ink-secondary">{emp.department.name}</span>}
              {emp.designation && <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-ink-secondary">{emp.designation.name}</span>}
            </div>
          </div>
        </div>
        <button onClick={toggleActive}
          className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${emp.isActive ? "border-red-200 text-red-600 hover:bg-red-50" : "border-green-200 text-green-600 hover:bg-green-50"}`}>
          {emp.isActive ? "Deactivate" : "Activate"}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line">
        {(["profile", "edit", "history", "reset"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize ${tab === t ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
            {t === "reset" ? "Reset Password" : t}
          </button>
        ))}
      </div>

      {/* Profile Tab */}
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
            ["Joined On", new Date(emp.createdAt).toLocaleDateString()],
          ].map(([label, value]) => (
            <div key={label as string}>
              <p className="text-xs font-medium text-ink-muted">{label}</p>
              <p className="text-sm text-ink">{value ?? "—"}</p>
            </div>
          ))}
        </div>
      )}

      {/* Edit Tab */}
      {tab === "edit" && (
        <form onSubmit={saveEdit} className="rounded-card border border-line bg-card p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: "Full Name", key: "name", type: "text" },
              { label: "Email", key: "email", type: "email" },
              { label: "Phone", key: "contactNumber", type: "tel" },
              { label: "Emergency Contact", key: "emergencyContact", type: "tel" },
              { label: "Date of Joining", key: "dateOfJoining", type: "date" },
              { label: "Date of Birth", key: "dateOfBirth", type: "date" },
              { label: "Address", key: "address", type: "text" },
              { label: "Aadhar Number", key: "aadharNumber", type: "text" },
              { label: "PAN Number", key: "panNumber", type: "text" },
              { label: "Bank Account", key: "bankAccountNumber", type: "text" },
              { label: "IFSC Code", key: "ifscCode", type: "text" },
            ].map(({ label, key, type }) => (
              <div key={key}>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">{label}</label>
                <input type={type} value={editForm[key] ?? ""} onChange={(e) => setEditForm((f) => ({ ...f, [key]: e.target.value }))}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
            ))}

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">Role</label>
              <select value={editForm.role} onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500">
                {ROLES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">Department</label>
              <select value={editForm.departmentId} onChange={(e) => setEditForm((f) => ({ ...f, departmentId: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="">— Select —</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">Designation</label>
              <select value={editForm.designationId} onChange={(e) => setEditForm((f) => ({ ...f, designationId: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="">— Select —</option>
                {designations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>

          {editMsg && (
            <p className={`text-sm ${editMsg.includes("success") ? "text-green-600" : "text-red-500"}`}>{editMsg}</p>
          )}
          <div className="flex justify-end">
            <button type="submit" disabled={editBusy}
              className="rounded-lg bg-brand-500 px-6 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">
              {editBusy ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      )}

      {/* History Tab */}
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

      {/* Reset Password Tab */}
      {tab === "reset" && (
        <div className="max-w-sm rounded-card border border-line bg-card p-6 space-y-3">
          <h3 className="font-medium text-ink">Reset Password</h3>
          <p className="text-xs text-ink-muted">Set a new password for {emp.name}</p>
          <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          {pwdMsg && <p className={`text-xs ${pwdMsg.includes("success") ? "text-green-600" : "text-red-500"}`}>{pwdMsg}</p>}
          <button onClick={resetPassword} disabled={pwdBusy || !newPwd.trim()}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">
            {pwdBusy ? "Resetting…" : "Reset Password"}
          </button>
        </div>
      )}
    </div>
  );
}
