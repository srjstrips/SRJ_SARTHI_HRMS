"use client";
import { useEffect, useMemo, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { BTN_OUTLINE, BTN_PRIMARY, BTN_DANGER_OUTLINE, CARD, Chip, Empty, INPUT, PageTitle } from "@/components/kit";

type Dept = { id: number; name: string; companyId: number };
type Company = { id: number; name: string; shortName?: string | null };
type Person = { id: number; name: string; username: string; role: string; designation: string | null; status?: string; department?: { name: string } | null };
type Approver = { user: Person; departments: { id: number; name: string }[] };

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin", director: "Director", hr: "HR", hod: "HOD", sub_hod: "Sub HOD", employee: "Employee",
};
const isHr = (p: Person) => p.role === "hr" || /\bhr\b|human resource/i.test(p.designation ?? "");

export default function SignupApproversPage() {
  const [role, setRole] = useState<string | null>(null);
  const [approvers, setApprovers] = useState<Approver[] | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [editing, setEditing] = useState<{ person: Person | null; deptIds: number[] } | null>(null);

  async function loadApprovers() {
    try { setApprovers(await apiJson<Approver[]>("/signup/approvers")); }
    catch (e) { toast.error((e as Error).message); setApprovers([]); }
  }

  useEffect(() => {
    const r = localStorage.getItem("role");
    setRole(r);
    if (r !== "super_admin") return;
    loadApprovers();
    apiJson<Dept[]>("/masters/departments").then(setDepts).catch(() => undefined);
    apiJson<Company[]>("/masters/companies").then(setCompanies).catch(() => undefined);
    apiJson<{ items: Person[] }>("/users?status=active").then((r) => setPeople(r.items ?? [])).catch(() => undefined);
  }, []);

  async function remove(a: Approver) {
    if (!confirm(`Remove ${a.user.name} as a sign-up approver?`)) return;
    try {
      await apiJson(`/signup/approvers/${a.user.id}`, { method: "PUT", body: JSON.stringify({ departmentIds: [] }) });
      toast.success(`${a.user.name} removed`);
      loadApprovers();
    } catch (e) { toast.error((e as Error).message); }
  }

  if (role && role !== "super_admin") {
    return <Empty title="Only Super admin can manage sign-up approvers" />;
  }

  return (
    <div className="space-y-6">
      <PageTitle
        title="Signup approvers"
        subtitle="Choose who approves new employee sign-ups, and for which departments. Super admin can always approve every sign-up."
      >
        <button type="button" className={BTN_PRIMARY} onClick={() => setEditing({ person: null, deptIds: [] })}>
          + Add approver
        </button>
      </PageTitle>

      {approvers === null ? (
        <p className="text-ink-muted">Loading…</p>
      ) : approvers.length === 0 ? (
        <div className={`${CARD} p-8 text-center`}>
          <p className="text-base text-ink-secondary">No approvers yet, so only Super admin can approve sign-ups.</p>
          <button type="button" className={`${BTN_OUTLINE} mt-4`} onClick={() => setEditing({ person: null, deptIds: [] })}>
            Add the first approver
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {approvers.map((a) => (
            <li key={a.user.id} className={`${CARD} flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between`}>
              <div className="min-w-0">
                <div className="text-base font-bold text-ink">
                  {a.user.name} <span className="font-normal text-ink-muted">@{a.user.username}</span>
                </div>
                <div className="text-sm text-ink-muted">
                  {[a.user.designation, ROLE_LABEL[a.user.role] ?? a.user.role].filter(Boolean).join(" · ")}
                  {a.user.status && a.user.status !== "active" && <span className="ml-2 text-danger">(account {a.user.status})</span>}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {a.departments.map((d) => <Chip key={d.id} tone="brand">{d.name}</Chip>)}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" className={BTN_OUTLINE} onClick={() => setEditing({ person: a.user, deptIds: a.departments.map((d) => d.id) })}>
                  Edit
                </button>
                <button type="button" className={BTN_DANGER_OUTLINE} onClick={() => remove(a)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ApproverModal
          initial={editing}
          people={people}
          depts={depts}
          companies={companies}
          takenIds={(approvers ?? []).map((a) => a.user.id)}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); loadApprovers(); }}
        />
      )}
    </div>
  );
}

function ApproverModal({
  initial, people, depts, companies, takenIds, onClose, onSaved,
}: {
  initial: { person: Person | null; deptIds: number[] };
  people: Person[];
  depts: Dept[];
  companies: Company[];
  takenIds: number[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [person, setPerson] = useState<Person | null>(initial.person);
  const [deptIds, setDeptIds] = useState<number[]>(initial.deptIds);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = !!initial.person;

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return people
      .filter((p) => p.role !== "super_admin" && !takenIds.includes(p.id))
      .filter((p) => !t || p.name.toLowerCase().includes(t) || p.username.toLowerCase().includes(t) || (p.designation ?? "").toLowerCase().includes(t))
      .sort((a, b) => Number(isHr(b)) - Number(isHr(a)) || a.name.localeCompare(b.name))
      .slice(0, 30);
  }, [people, q, takenIds]);

  // Departments grouped by company (names can repeat across companies).
  const groups = useMemo(() => {
    const byCo = new Map<number, Dept[]>();
    for (const d of depts) byCo.set(d.companyId, [...(byCo.get(d.companyId) ?? []), d]);
    return [...byCo.entries()].map(([cid, list]) => ({
      company: companies.find((c) => c.id === cid)?.name ?? `Company #${cid}`,
      depts: list.sort((a, b) => a.name.localeCompare(b.name)),
    })).sort((a, b) => a.company.localeCompare(b.company));
  }, [depts, companies]);

  const toggle = (id: number, on: boolean) => setDeptIds((cur) => (on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id)));
  const toggleAll = (ids: number[], on: boolean) => setDeptIds((cur) => (on ? [...new Set([...cur, ...ids])] : cur.filter((x) => !ids.includes(x))));

  async function save() {
    if (!person) return toast.error("Choose a person first");
    if (!deptIds.length) return toast.error("Tick at least one department");
    setSaving(true);
    try {
      await apiJson(`/signup/approvers/${person.id}`, { method: "PUT", body: JSON.stringify({ departmentIds: deptIds }) });
      toast.success(`${person.name} can now approve sign-ups for ${deptIds.length} department${deptIds.length === 1 ? "" : "s"}`);
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => !saving && onClose()}>
      <div className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90vh] sm:rounded-[16px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-[1.125rem] font-bold">{isEdit ? `Edit ${initial.person!.name}` : "Add sign-up approver"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-ink-muted hover:text-ink">✕</button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* step 1: person */}
          <section>
            <h3 className="mb-2 text-sm font-semibold">1. Who approves</h3>
            {person ? (
              <div className="flex items-center justify-between gap-3 rounded-[12px] border-2 border-brand bg-brand-light px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate font-bold">{person.name}</div>
                  <div className="truncate text-sm text-ink-muted">
                    {[person.designation, ROLE_LABEL[person.role] ?? person.role, person.department?.name].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {!isEdit && (
                  <button type="button" className="text-sm font-semibold text-brand-600 hover:underline" onClick={() => setPerson(null)}>
                    Change
                  </button>
                )}
              </div>
            ) : (
              <>
                <input className={INPUT} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, username or designation (e.g. HR Manager)" autoFocus />
                <ul className="mt-2 max-h-64 divide-y divide-divider overflow-y-auto rounded-[12px] border border-line">
                  {matches.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">No matching active employees</li>}
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => setPerson(p)} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-surface">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{p.name}</span>
                          <span className="block truncate text-sm text-ink-muted">
                            {[p.designation, ROLE_LABEL[p.role] ?? p.role, p.department?.name].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {isHr(p) && <Chip tone="info">HR</Chip>}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {/* step 2: departments */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">2. Departments they approve</h3>
              <span className="text-sm text-ink-muted">{deptIds.length} selected</span>
            </div>
            {groups.length === 0 && <p className="text-sm text-ink-muted">Loading departments…</p>}
            <div className="space-y-4">
              {groups.map((g) => {
                const ids = g.depts.map((d) => d.id);
                const allOn = ids.every((id) => deptIds.includes(id));
                return (
                  <div key={g.company} className="rounded-[12px] border border-line p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-bold text-ink-secondary">{g.company}</span>
                      <button type="button" className="text-sm font-semibold text-brand-600 hover:underline" onClick={() => toggleAll(ids, !allOn)}>
                        {allOn ? "Clear all" : "Select all"}
                      </button>
                    </div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {g.depts.map((d) => (
                        <label key={d.id} className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-[8px] px-2 hover:bg-surface">
                          <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={deptIds.includes(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
                          <span className="text-base">{d.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex justify-end gap-2 border-t border-line px-5 py-4">
          <button type="button" className={BTN_OUTLINE} onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className={BTN_PRIMARY} onClick={save} disabled={saving || !person || !deptIds.length}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
