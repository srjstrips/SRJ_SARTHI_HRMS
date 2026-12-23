"use client";
import { useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface EmployeeBalance {
  id: number;
  name: string;
  username: string;
  role: string;
  designation: string | null;
  department: { name: string } | null;
  balance: {
    casual: number;
    sick: number;
    earned: number;
  } | null;
}

const THIS_YEAR = new Date().getFullYear();
const YEARS = [THIS_YEAR - 1, THIS_YEAR, THIS_YEAR + 1];
const DEFAULT_BAL = { casual: 12, sick: 10, earned: 15 };

export default function LeaveBalanceAdminPage() {
  const [year, setYear] = useState(THIS_YEAR);
  const [employees, setEmployees] = useState<EmployeeBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<number | null>(null); // userId being edited
  const [editVals, setEditVals] = useState({ casual: 0, sick: 0, earned: 0 });
  const [saveBusy, setSaveBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkVals, setBulkVals] = useState({ casual: 12, sick: 10, earned: 15 });
  const [showBulk, setShowBulk] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<EmployeeBalance[]>(`/leave/admin/balances?year=${year}`);
      setEmployees(data ?? []);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [year]);

  function startEdit(emp: EmployeeBalance) {
    setEditing(emp.id);
    setEditVals({
      casual: Number(emp.balance?.casual ?? DEFAULT_BAL.casual),
      sick: Number(emp.balance?.sick ?? DEFAULT_BAL.sick),
      earned: Number(emp.balance?.earned ?? DEFAULT_BAL.earned),
    });
  }

  async function saveEdit(userId: number) {
    setSaveBusy(true);
    try {
      const updated = await apiJson<EmployeeBalance["balance"]>(
        `/leave/admin/balances/${userId}?year=${year}`,
        { method: "PATCH", body: JSON.stringify(editVals) }
      );
      setEmployees((prev) => prev.map((e) =>
        e.id === userId ? { ...e, balance: updated } : e
      ));
      setEditing(null);
    } catch (e) { toast.error((e as Error).message); } finally { setSaveBusy(false); }
  }

  async function applyBulk() {
    if (!confirm(`Sare employees ko ${year} ke liye: Casual=${bulkVals.casual}, Sick=${bulkVals.sick}, Earned=${bulkVals.earned} set karna chahte hain?`)) return;
    setBulkBusy(true);
    try {
      const visible = filtered;
      await Promise.all(visible.map((emp) =>
        apiJson(`/leave/admin/balances/${emp.id}?year=${year}`, {
          method: "PATCH",
          body: JSON.stringify(bulkVals),
        })
      ));
      await load();
      setShowBulk(false);
    } catch (e) { toast.error((e as Error).message); } finally { setBulkBusy(false); }
  }

  const filtered = employees.filter((e) =>
    !search || e.name.toLowerCase().includes(search.toLowerCase()) ||
    e.username.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[1.5rem] font-semibold text-ink">Leave Balance Setup</h1>
          <p className="text-[1.125rem] text-ink-secondary mt-0.5">
            Har employee ka yearly leave quota set karo
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button
            onClick={() => setShowBulk((v) => !v)}
            className="rounded-lg border border-brand-500 px-4 py-2 text-[1.125rem] font-medium text-brand-500 hover:bg-brand-50"
          >
            Bulk Set
          </button>
        </div>
      </div>

      {/* Bulk set panel */}
      {showBulk && (
        <div className="rounded-card border border-line bg-card p-4 flex flex-wrap gap-4 items-end">
          <p className="w-full text-[1.125rem] font-medium text-ink-secondary">
            Sare visible employees ke liye ek saath set karo (existing values overwrite honge):
          </p>
          {(["casual", "sick", "earned"] as const).map((type) => (
            <div key={type}>
              <label className="block text-[1.125rem] text-ink-secondary mb-1 capitalize">{type}</label>
              <input
                type="number" min={0} max={365}
                value={bulkVals[type]}
                onChange={(e) => setBulkVals((v) => ({ ...v, [type]: Number(e.target.value) }))}
                className="w-20 rounded-lg border border-line bg-surface px-2 py-1.5 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          ))}
          <button
            onClick={applyBulk}
            disabled={bulkBusy}
            className="rounded-lg bg-brand-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {bulkBusy ? "Applying…" : `Apply to ${filtered.length} employees`}
          </button>
        </div>
      )}

      {/* Search */}
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name or username…"
        className="w-full max-w-sm rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-500"
      />

      {/* Legend */}
      <div className="flex gap-4 text-[1.125rem] text-ink-muted">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" /> Casual</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-400 inline-block" /> Sick</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" /> Earned</span>
      </div>

      {/* Table */}
      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No employees found</div>
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-card">
          <table className="w-full text-[1.125rem]">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Employee", "Department", "Casual", "Sick", "Earned", "Total", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[1.125rem] font-semibold uppercase tracking-wide text-ink-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((emp) => {
                const isEditing = editing === emp.id;
                const bal = isEditing ? editVals : (emp.balance ?? DEFAULT_BAL);
                // Balances arrive as strings (Prisma Decimal); add them as numbers.
                const total = Number(bal.casual) + Number(bal.sick) + Number(bal.earned);
                const isDefault = emp.balance === null;

                return (
                  <tr key={emp.id} className={`hover:bg-surface-hover ${isEditing ? "bg-brand-50/30" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{emp.name}</div>
                      <div className="text-[1.125rem] text-ink-muted">@{emp.username} · {emp.role}</div>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary text-[1.125rem]">
                      {emp.department?.name ?? "—"}
                    </td>

                    {/* Casual */}
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input type="number" min={0} max={365} value={editVals.casual}
                          onChange={(e) => setEditVals((v) => ({ ...v, casual: Number(e.target.value) }))}
                          className="w-16 rounded border border-line px-2 py-1 text-[1.125rem] focus:outline-none focus:ring-2 focus:ring-brand-500" />
                      ) : (
                        <span className={`font-semibold text-blue-600 ${isDefault ? "opacity-50" : ""}`}>{bal.casual}</span>
                      )}
                    </td>

                    {/* Sick */}
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input type="number" min={0} max={365} value={editVals.sick}
                          onChange={(e) => setEditVals((v) => ({ ...v, sick: Number(e.target.value) }))}
                          className="w-16 rounded border border-line px-2 py-1 text-[1.125rem] focus:outline-none focus:ring-2 focus:ring-brand-500" />
                      ) : (
                        <span className={`font-semibold text-red-500 ${isDefault ? "opacity-50" : ""}`}>{bal.sick}</span>
                      )}
                    </td>

                    {/* Earned */}
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input type="number" min={0} max={365} value={editVals.earned}
                          onChange={(e) => setEditVals((v) => ({ ...v, earned: Number(e.target.value) }))}
                          className="w-16 rounded border border-line px-2 py-1 text-[1.125rem] focus:outline-none focus:ring-2 focus:ring-brand-500" />
                      ) : (
                        <span className={`font-semibold text-green-600 ${isDefault ? "opacity-50" : ""}`}>{bal.earned}</span>
                      )}
                    </td>

                    {/* Total */}
                    <td className="px-4 py-3">
                      <span className="font-bold text-ink">{total}</span>
                      {isDefault && <span className="ml-1 text-[1.125rem] text-ink-muted">(default)</span>}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <div className="flex gap-2">
                          <button onClick={() => saveEdit(emp.id)} disabled={saveBusy}
                            className="text-[1.125rem] font-medium text-brand-500 hover:text-brand-700 disabled:opacity-50">
                            {saveBusy ? "Saving…" : "Save"}
                          </button>
                          <button onClick={() => setEditing(null)}
                            className="text-[1.125rem] text-ink-muted hover:text-ink">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => startEdit(emp)}
                          className="text-[1.125rem] text-brand-500 hover:underline">
                          Edit
                        </button>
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
