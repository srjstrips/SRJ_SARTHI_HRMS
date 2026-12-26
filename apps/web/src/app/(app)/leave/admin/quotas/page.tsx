"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Department { id: number; name: string }
interface Designation { id: number; name: string }
interface QuotaRule {
  id: number;
  departmentId: number;
  department: { name: string };
  designation: string;
  casual: number;
  sick: number;
  earned: number;
}

const ZERO = { casual: 0, sick: 0, earned: 0 };

export default function LeaveQuotaRulesPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [rules, setRules] = useState<QuotaRule[]>([]);
  const [loading, setLoading] = useState(true);

  const [deptId, setDeptId] = useState<number | "">("");
  const [designation, setDesignation] = useState("");
  const [vals, setVals] = useState(ZERO);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editVals, setEditVals] = useState(ZERO);
  const [editBusy, setEditBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [depts, desigs, qr] = await Promise.all([
        apiJson<Department[]>("/masters/departments"),
        apiJson<Designation[]>("/masters/designations"),
        apiJson<QuotaRule[]>("/leave/admin/quota-rules"),
      ]);
      setDepartments(depts ?? []);
      setDesignations(desigs ?? []);
      setRules(qr ?? []);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function addRule(e: React.FormEvent) {
    e.preventDefault();
    if (!deptId) return toast.error("Pick a department");
    if (!designation.trim()) return toast.error("Pick a designation");
    setSaving(true);
    try {
      await apiJson("/leave/admin/quota-rules", {
        method: "PUT",
        body: JSON.stringify({ departmentId: deptId, designation: designation.trim(), ...vals }),
      });
      toast.success("Quota rule saved");
      setDeptId(""); setDesignation(""); setVals(ZERO);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(r: QuotaRule) {
    setEditingId(r.id);
    setEditVals({ casual: Number(r.casual), sick: Number(r.sick), earned: Number(r.earned) });
  }

  async function saveEdit(r: QuotaRule) {
    setEditBusy(true);
    try {
      await apiJson("/leave/admin/quota-rules", {
        method: "PUT",
        body: JSON.stringify({ departmentId: r.departmentId, designation: r.designation, ...editVals }),
      });
      setEditingId(null);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEditBusy(false);
    }
  }

  async function removeRule(id: number) {
    if (!confirm("Delete this quota rule? Users already on this department+designation keep their current balance; only future new balances stop using it.")) return;
    try {
      await apiJson(`/leave/admin/quota-rules/${id}/delete`, { method: "POST" });
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-[1.25rem] font-semibold text-ink">Leave quotas</h1>
        <p className="mt-0.5 text-base text-ink-secondary">
          Set Casual/Sick/Earned days per department + designation. New employees with no matching rule start at 0 days until one is assigned.
        </p>
      </div>

      {/* Add / update rule */}
      <form onSubmit={addRule} className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-card p-4">
        <div>
          <label className="mb-1 block text-base text-ink-secondary">Department</label>
          <select
            value={deptId}
            onChange={(e) => setDeptId(e.target.value ? Number(e.target.value) : "")}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">Select…</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-base text-ink-secondary">Designation</label>
          <select
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">Select…</option>
            {designations.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
        </div>
        {(["casual", "sick", "earned"] as const).map((type) => (
          <div key={type}>
            <label className="mb-1 block text-base capitalize text-ink-secondary">{type}</label>
            <input
              type="number" min={0} max={365}
              value={vals[type]}
              onChange={(e) => setVals((v) => ({ ...v, [type]: Number(e.target.value) }))}
              className="w-20 rounded-lg border border-line bg-surface px-2 py-1.5 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        ))}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand-500 px-4 py-2 text-base font-medium text-white hover:bg-brand-600 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save rule"}
        </button>
      </form>

      {/* Existing rules */}
      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : rules.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No quota rules yet. Add one above.</div>
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-card">
          <table className="w-full text-base">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Department", "Designation", "Casual", "Sick", "Earned", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-base font-semibold uppercase tracking-wide text-ink-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rules.map((r) => {
                const isEditing = editingId === r.id;
                const bal = isEditing ? editVals : { casual: Number(r.casual), sick: Number(r.sick), earned: Number(r.earned) };
                return (
                  <tr key={r.id} className={`hover:bg-surface-hover ${isEditing ? "bg-brand-50/30" : ""}`}>
                    <td className="px-4 py-3 text-ink">{r.department.name}</td>
                    <td className="px-4 py-3 text-ink">{r.designation}</td>
                    {(["casual", "sick", "earned"] as const).map((type) => (
                      <td key={type} className="px-4 py-3">
                        {isEditing ? (
                          <input
                            type="number" min={0} max={365}
                            value={editVals[type]}
                            onChange={(e) => setEditVals((v) => ({ ...v, [type]: Number(e.target.value) }))}
                            className="w-16 rounded border border-line px-2 py-1 text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        ) : (
                          <span className="font-semibold text-ink">{bal[type]}</span>
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <div className="flex gap-2">
                          <button onClick={() => saveEdit(r)} disabled={editBusy} className="text-base font-medium text-brand-500 hover:text-brand-700 disabled:opacity-50">
                            {editBusy ? "Saving…" : "Save"}
                          </button>
                          <button onClick={() => setEditingId(null)} className="text-base text-ink-muted hover:text-ink">Cancel</button>
                        </div>
                      ) : (
                        <div className="flex gap-3">
                          <button onClick={() => startEdit(r)} className="text-base text-brand-500 hover:underline">Edit</button>
                          <button onClick={() => removeRule(r.id)} className="text-base text-red-600 hover:underline">Delete</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
