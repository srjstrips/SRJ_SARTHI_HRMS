"use client";
import { useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Employee {
  id: number;
  username: string;
  name: string;
  email: string | null;
  role: string;
  status: "active" | "pending" | "inactive";
  designation: string | null;
  department?: { name: string } | null;
  subDepartment?: { name: string } | null;
  profile?: { contactNumber: string | null; employeeId: string | null } | null;
  companyMap?: { company: { id: number; name: string } }[];
  hodOfSubDepartments?: { subDepartment: { name: string } }[];
}

type TeamSummary = { department: { name: string } | null; total: number; hods: number; employees: number; members: { id: number; isMe: boolean }[] };
const ROLE_LABEL: Record<string, string> = { hod: "HOD", sub_hod: "Sub HOD", employee: "Employee", hr: "HR", director: "Director", super_admin: "Admin" };
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

const ROLES = ["", "super_admin", "director", "hr", "hod", "sub_hod", "employee"];

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [myRole] = useState(() => typeof window !== "undefined" ? localStorage.getItem("role") ?? "" : "");
  const fileRef = useRef<HTMLInputElement>(null);
  // HOD: department totals shown beside the heading (same numbers as the employee "My team" page)
  const [team, setTeam] = useState<TeamSummary | null>(null);
  useEffect(() => {
    if (myRole === "hod") apiJson<TeamSummary>("/users/team").then(setTeam).catch(() => {});
  }, [myRole]);
  const meId = team?.members.find((m) => m.isMe)?.id;

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (roleFilter) params.set("role", roleFilter);
      const data = await apiJson<{ items: Employee[] }>(`/users?${params}`);
      setEmployees(data.items ?? []);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [search, roleFilter]);

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/users/bulk-import", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        body: form,
      });
      if (!res.ok) throw new Error("Import failed");
      await load();
    } catch (err) { toast.error((err as Error).message); } finally {
      setImportBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function toggleActive(id: number, current: boolean) {
    try {
      if (current) await apiJson(`/users/${id}/deactivate`, { method: "POST" });
      else await apiJson(`/users/${id}`, { method: "PATCH", body: JSON.stringify({ status: "active" }) });
      setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, status: current ? "inactive" : "active" } : e)));
    } catch (e) { toast.error((e as Error).message); }
  }

  async function deleteEmployee(id: number, name: string) {
    if (!confirm(
      `"${name}" ko permanently delete karna chahte hain?\n\n` +
      `Iske saath unka SAARA data bhi delete hoga: tasks (jo unhone diye ya unhe mile), SOPs, Kaizens, KRAs, ratings, notices, complaints, attendance, leaves, chat.\n\n` +
      `Team members delete nahi honge. Yeh action undo nahi hoga.`,
    )) return;
    try {
      await apiJson(`/users/${id}`, { method: "DELETE" });
      setEmployees((prev) => prev.filter((e) => e.id !== id));
    } catch (err) { toast.error((err as Error).message); }
  }

  const canDelete = ["super_admin", "director", "hr"].includes(myRole);

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.25rem] font-semibold text-ink">{myRole === "hod" ? "Team members" : "Employees"}</h1>
          {myRole === "hod" && team?.department && <p className="text-base text-ink-secondary">Everyone in the {team.department.name} department</p>}
        </div>
        {myRole === "hod" && team?.department && (
          <div className="flex flex-wrap gap-2.5">
            {([["Total", team.total], ["Heads", team.hods], ["Employees", team.employees]] as const).map(([label, n]) => (
              <div key={label} className="flex items-baseline gap-2 rounded-[16px] border border-line bg-white px-4 py-2">
                <span className="text-[1.25rem] font-semibold leading-tight text-ink">{n}</span>
                <span className="text-sm text-ink-muted">{label}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <label className={`cursor-pointer rounded-lg border border-line px-3 py-2 text-base font-medium text-ink-secondary hover:bg-surface-hover ${importBusy ? "opacity-50 pointer-events-none" : ""}`}>
            {importBusy ? "Importing…" : "Import Excel"}
            <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImport} />
          </label>
          <button
            onClick={() => setShowAdd(true)}
            className="rounded-lg bg-brand-500 px-4 py-2 text-base font-medium text-white hover:bg-brand-600"
          >
            + Add Employee
          </button>
        </div>
      </div>

      <div className="flex gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, username, email…"
          className="flex-1 rounded-lg border border-line bg-card px-3 py-2 text-base text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-line bg-card px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          {ROLES.map((r) => <option key={r} value={r}>{r || "All Roles"}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : employees.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No employees found</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-base">
            <thead className="border-b border-line">
              <tr>
                {["Name", "Username", "Role", "Company", "Department", "Designation", "Phone", "Status", ""].map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-surface">
                  <td className="px-4 py-3 font-medium text-ink">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-light text-sm font-semibold text-ink">{initials(emp.name)}</span>
                      <a href={`/employees/${emp.id}`} className="hover:text-brand-500">{emp.name}</a>
                      {emp.id === meId && <span className="rounded-full bg-[#F5F5F4] px-2 py-0.5 text-sm font-medium text-ink-secondary">You</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{emp.username}</td>
                  <td className="px-4 py-3">
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${emp.role === "hod" || emp.role === "sub_hod" ? "bg-[#FFEDD5] text-[#9A3412]" : "bg-[#F5F5F4] text-[#44403C]"}`}>{ROLE_LABEL[emp.role] ?? emp.role}</span>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">
                    {emp.companyMap?.[0]?.company?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">
                    <div>{emp.department?.name ?? "—"}</div>
                    {emp.subDepartment?.name && (
                      <div className="text-base text-ink-muted">{emp.subDepartment.name}</div>
                    )}
                    {emp.role === "hod" && emp.hodOfSubDepartments && emp.hodOfSubDepartments.length > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {emp.hodOfSubDepartments.map((h, i) => (
                          <span key={i} className="rounded bg-orange-50 px-1.5 py-0.5 text-base text-orange-700">HOD: {h.subDepartment.name}</span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{emp.designation ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-secondary">{emp.profile?.contactNumber ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-base font-medium capitalize ${
                      emp.status === "active" ? "bg-green-50 text-green-700"
                      : emp.status === "pending" ? "bg-yellow-50 text-yellow-700"
                      : "bg-red-50 text-red-600"
                    }`}>
                      {emp.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-3 whitespace-nowrap">
                      <a href={`/employees/${emp.id}`} className="text-base text-brand-500 hover:underline">View</a>
                      <button onClick={() => toggleActive(emp.id, emp.status === "active")} className="text-base text-ink-muted hover:text-ink">
                        {emp.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                      {canDelete && (
                        <button onClick={() => deleteEmployee(emp.id, emp.name)} className="text-base text-red-500 hover:text-red-700">
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && <AddEmployeeModal onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddEmployeeModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", role: "employee", contactNumber: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiJson("/users", { method: "POST", body: JSON.stringify(form) });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-card bg-card p-6 shadow-xl">
        <h2 className="mb-4 text-base font-semibold text-ink">Add Employee</h2>
        <form onSubmit={submit} className="space-y-3">
          {[
            { label: "Full Name", key: "name", type: "text" },
            { label: "Username", key: "username", type: "text" },
            { label: "Email", key: "email", type: "email" },
            { label: "Password", key: "password", type: "password" },
            { label: "Phone", key: "contactNumber", type: "tel" },
          ].map(({ label, key, type }) => (
            <div key={key}>
              <label className="mb-1 block text-base font-medium text-ink-secondary">{label}</label>
              <input
                type={type}
                value={(form as never)[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          ))}
          <div>
            <label className="mb-1 block text-base font-medium text-ink-secondary">Role</label>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {ROLES.filter(Boolean).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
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
