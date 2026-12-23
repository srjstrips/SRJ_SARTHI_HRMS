"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Company { id: number; name: string; }
interface UserBasic { id: number; name: string; username: string; role: string; }
interface SubDept { id: number; name: string; department: { id: number; name: string }; }
interface CompanyAssignment { userId: number; companyId: number; user: UserBasic; }
interface HodAssignment {
  hodUserId: number;
  subDepartmentId: number;
  hodUser: UserBasic;
  subDepartment: SubDept;
}

// ─── Main Page ───────────────────────────────────────────────────────────────

type Tab = "company" | "hod";

export default function AssignmentsPage() {
  const [tab, setTab] = useState<Tab>("company");

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-[1.5rem] font-semibold text-ink">Assignments</h1>

      <div className="flex border-b border-line">
        {([["company", "Company Assign"], ["hod", "HOD Assign"]] as [Tab, string][]).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-5 py-2 text-[1.125rem] font-medium transition-colors ${tab === key ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "company" ? <CompanyAssignTab /> : <HodAssignTab />}
    </div>
  );
}

// ─── Company Assign Tab ───────────────────────────────────────────────────────

function CompanyAssignTab() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<number | "">("");
  const [assignments, setAssignments] = useState<CompanyAssignment[]>([]);
  const [allUsers, setAllUsers] = useState<UserBasic[]>([]);
  const [selectedUser, setSelectedUser] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiJson<Company[]>("/masters/companies").then(setCompanies).catch((e) => toast.error(e.message));
    apiJson<{ items: UserBasic[] }>("/users").then((d) => setAllUsers(d.items ?? [])).catch((e) => toast.error(e.message));
  }, []);

  useEffect(() => {
    if (!selectedCompany) { setAssignments([]); return; }
    setLoading(true);
    apiJson<CompanyAssignment[]>(`/masters/company-assignments?companyId=${selectedCompany}`)
      .then(setAssignments).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
  }, [selectedCompany]);

  const assignedUserIds = new Set(assignments.map((a) => a.userId));
  const unassignedUsers = allUsers.filter((u) => !assignedUserIds.has(u.id));

  async function assign() {
    if (!selectedUser || !selectedCompany) return;
    setBusy(true);
    try {
      await apiJson("/masters/company-assignments", {
        method: "POST",
        body: JSON.stringify({ userId: selectedUser, companyId: selectedCompany }),
      });
      const user = allUsers.find((u) => u.id === selectedUser)!;
      setAssignments((prev) => [...prev, { userId: Number(selectedUser), companyId: Number(selectedCompany), user }]);
      setSelectedUser("");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  async function remove(userId: number) {
    if (!selectedCompany) return;
    try {
      await apiJson("/masters/company-assignments", {
        method: "DELETE",
        body: JSON.stringify({ userId, companyId: selectedCompany }),
      });
      setAssignments((prev) => prev.filter((a) => a.userId !== userId));
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-4">
      <p className="text-[1.125rem] text-ink-secondary">
        Employee ko company se assign karo — HR/HOD sirf apni company ke employees dekhenge.
      </p>

      {/* Company select */}
      <div className="flex gap-3 items-center">
        <label className="text-[1.125rem] font-medium text-ink-secondary w-24 shrink-0">Company</label>
        <select
          value={selectedCompany}
          onChange={(e) => setSelectedCompany(e.target.value ? Number(e.target.value) : "")}
          className="rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500 w-64"
        >
          <option value="">— Select Company —</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {selectedCompany && (
        <>
          {/* Add user */}
          <div className="flex gap-2 items-center">
            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value ? Number(e.target.value) : "")}
              className="rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500 flex-1 max-w-xs"
            >
              <option value="">— Select Employee to Add —</option>
              {unassignedUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} (@{u.username}) — {u.role}</option>
              ))}
            </select>
            <button
              onClick={assign}
              disabled={busy || !selectedUser}
              className="rounded-lg bg-brand-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {busy ? "Adding…" : "Add to Company"}
            </button>
          </div>

          {/* Current assignments */}
          <div className="rounded-card border border-line bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-line bg-surface text-[1.125rem] font-semibold uppercase tracking-wide text-ink-muted">
              Assigned Employees ({assignments.length})
            </div>
            {loading ? (
              <div className="py-8 text-center text-ink-muted text-[1.125rem]">Loading…</div>
            ) : assignments.length === 0 ? (
              <div className="py-8 text-center text-ink-muted text-[1.125rem]">Koi employee assign nahi hai</div>
            ) : (
              <ul className="divide-y divide-line">
                {assignments.map((a) => (
                  <li key={a.userId} className="flex items-center justify-between px-4 py-3 hover:bg-surface-hover">
                    <div>
                      <span className="text-[1.125rem] font-medium text-ink">{a.user.name}</span>
                      <span className="ml-2 text-[1.125rem] text-ink-muted">@{a.user.username}</span>
                      <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[1.125rem] text-brand-700 capitalize">{a.user.role}</span>
                    </div>
                    <button
                      onClick={() => remove(a.userId)}
                      className="text-[1.125rem] text-red-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── HOD Assign Tab ───────────────────────────────────────────────────────────

function HodAssignTab() {
  const [assignments, setAssignments] = useState<HodAssignment[]>([]);
  const [hodUsers, setHodUsers] = useState<UserBasic[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<number | "">("");
  const [depts, setDepts] = useState<{ id: number; name: string; subDepartments: { id: number; name: string }[] }[]>([]);
  const [selectedHod, setSelectedHod] = useState<number | "">("");
  const [selectedSubDept, setSelectedSubDept] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiJson<HodAssignment[]>("/masters/hod-assignments"),
      apiJson<{ items: UserBasic[] }>("/users?role=hod"),
      apiJson<Company[]>("/masters/companies"),
    ]).then(([a, u, c]) => {
      setAssignments(a);
      setHodUsers(u.items ?? []);
      setCompanies(c);
    }).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedCompany) { setDepts([]); return; }
    apiJson<typeof depts>(`/masters/departments?companyId=${selectedCompany}`)
      .then(setDepts).catch((e) => toast.error(e.message));
  }, [selectedCompany]);

  const subDepts = depts.flatMap((d) => d.subDepartments.map((s) => ({ ...s, deptName: d.name })));

  async function assign() {
    if (!selectedHod || !selectedSubDept) return;
    setBusy(true);
    try {
      await apiJson("/masters/hod-assignments", {
        method: "POST",
        body: JSON.stringify({ hodUserId: selectedHod, subDepartmentId: selectedSubDept }),
      });
      const hod = hodUsers.find((u) => u.id === selectedHod)!;
      const sub = depts.flatMap((d) => d.subDepartments).find((s) => s.id === selectedSubDept)!;
      const dept = depts.find((d) => d.subDepartments.some((s) => s.id === selectedSubDept))!;
      setAssignments((prev) => [...prev, {
        hodUserId: Number(selectedHod),
        subDepartmentId: Number(selectedSubDept),
        hodUser: hod,
        subDepartment: { id: sub.id, name: sub.name, department: { id: dept.id, name: dept.name } },
      }]);
      setSelectedHod(""); setSelectedSubDept("");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  async function remove(hodUserId: number, subDepartmentId: number) {
    try {
      await apiJson("/masters/hod-assignments", {
        method: "DELETE",
        body: JSON.stringify({ hodUserId, subDepartmentId }),
      });
      setAssignments((prev) => prev.filter(
        (a) => !(a.hodUserId === hodUserId && a.subDepartmentId === subDepartmentId)
      ));
    } catch (e) { toast.error((e as Error).message); }
  }

  // Group assignments by HOD
  const byHod = assignments.reduce<Record<number, { hod: UserBasic; subs: HodAssignment[] }>>((acc, a) => {
    if (!acc[a.hodUserId]) acc[a.hodUserId] = { hod: a.hodUser, subs: [] };
    acc[a.hodUserId].subs.push(a);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <p className="text-[1.125rem] text-ink-secondary">
        HOD ko unke sub-departments se map karo — HOD sirf apne sub-department ke employees dekhenge.
      </p>

      {/* Add assignment form */}
      <div className="rounded-card border border-line bg-card p-4 space-y-3">
        <h3 className="text-[1.125rem] font-semibold text-ink">New HOD Assignment</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[1.125rem] text-ink-secondary">HOD User</label>
            <select
              value={selectedHod}
              onChange={(e) => setSelectedHod(e.target.value ? Number(e.target.value) : "")}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">— Select HOD —</option>
              {hodUsers.map((u) => <option key={u.id} value={u.id}>{u.name} (@{u.username})</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[1.125rem] text-ink-secondary">Company (filter)</label>
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value ? Number(e.target.value) : "")}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">— Select Company —</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[1.125rem] text-ink-secondary">Sub-Department</label>
            <select
              value={selectedSubDept}
              onChange={(e) => setSelectedSubDept(e.target.value ? Number(e.target.value) : "")}
              disabled={!selectedCompany}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50"
            >
              <option value="">— Select Sub-Dept —</option>
              {subDepts.map((s) => <option key={s.id} value={s.id}>{s.deptName} → {s.name}</option>)}
            </select>
          </div>
        </div>
        <button
          onClick={assign}
          disabled={busy || !selectedHod || !selectedSubDept}
          className="rounded-lg bg-brand-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-brand-600 disabled:opacity-50"
        >
          {busy ? "Assigning…" : "Assign HOD"}
        </button>
      </div>

      {/* Current assignments grouped by HOD */}
      <div className="rounded-card border border-line bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-line bg-surface text-[1.125rem] font-semibold uppercase tracking-wide text-ink-muted">
          Current HOD Assignments
        </div>
        {loading ? (
          <div className="py-8 text-center text-ink-muted text-[1.125rem]">Loading…</div>
        ) : Object.keys(byHod).length === 0 ? (
          <div className="py-8 text-center text-ink-muted text-[1.125rem]">Koi assignment nahi hai</div>
        ) : (
          <ul className="divide-y divide-line">
            {Object.values(byHod).map(({ hod, subs }) => (
              <li key={hod.id} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-[1.125rem] font-bold text-orange-600">
                    {hod.name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[1.125rem] font-medium text-ink">{hod.name}</span>
                      <span className="text-[1.125rem] text-ink-muted">@{hod.username}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {subs.map((a) => (
                        <span key={a.subDepartmentId}
                          className="inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[1.125rem] text-orange-700">
                          {a.subDepartment.department.name} → {a.subDepartment.name}
                          <button
                            onClick={() => remove(hod.id, a.subDepartmentId)}
                            className="ml-0.5 text-orange-400 hover:text-red-500 font-bold leading-none"
                            title="Remove"
                          >×</button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
