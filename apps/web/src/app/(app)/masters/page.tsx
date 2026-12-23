"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface MasterItem { id: number; name: string; shortName?: string | null; }

type MasterType = "departments" | "designations" | "companies";

const TABS: { key: MasterType; label: string }[] = [
  { key: "departments", label: "Departments" },
  { key: "designations", label: "Designations" },
  { key: "companies", label: "Companies" },
];

export default function MastersPage() {
  const [tab, setTab] = useState<MasterType>("departments");
  const [items, setItems] = useState<MasterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [delBusy, setDelBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [companies, setCompanies] = useState<MasterItem[]>([]);
  const [companyId, setCompanyId] = useState<number | "">("");

  async function load() {
    setLoading(true);
    try {
      let path = `/masters/${tab}`;
      if (tab === "departments") {
        const cs = companies.length ? companies : (await apiJson<MasterItem[]>("/masters/companies")) ?? [];
        if (!companies.length) setCompanies(cs);
        const cid = companyId || cs[0]?.id || "";
        if (cid !== companyId) setCompanyId(cid);
        if (cid) path += `?companyId=${cid}`;
      }
      const data = await apiJson<MasterItem[]>(path);
      setItems(data ?? []);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [tab, companyId]);

  async function add() {
    if (!newName.trim()) return;
    if (tab === "departments" && !companyId) { setErr("Select a company first"); return; }
    setAddBusy(true); setErr(null);
    try {
      const body = tab === "departments" ? { name: newName.trim(), companyId } : { name: newName.trim() };
      const created = await apiJson<MasterItem>(`/masters/${tab}`, { method: "POST", body: JSON.stringify(body) });
      setItems((prev) => [...prev, created]);
      setNewName("");
    } catch (e) { setErr((e as Error).message); } finally { setAddBusy(false); }
  }

  async function del(id: number) {
    setDelBusy(id);
    try {
      await apiJson(`/masters/${tab}/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) { setErr((e as Error).message); } finally { setDelBusy(null); }
  }

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-[1.5rem] font-semibold text-ink">Masters</h1>

      <div className="flex border-b border-line">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-[1.125rem] font-medium ${tab === t.key ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "departments" && (
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value ? Number(e.target.value) : "")}
          className="rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink">
          <option value="">— Select company —</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}

      <div className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder={`Add new ${tab.slice(0, -1)}…`}
          className="flex-1 rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <button onClick={add} disabled={addBusy || !newName.trim()}
          className="rounded-lg bg-brand-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-brand-600 disabled:opacity-50">
          {addBusy ? "Adding…" : "Add"}
        </button>
      </div>
      {err && <p className="text-[1.125rem] text-red-500">{err}</p>}

      {loading ? (
        <div className="py-10 text-center text-ink-muted">Loading…</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          {items.length === 0 ? (
            <p className="py-10 text-center text-[1.125rem] text-ink-muted">No {tab} yet</p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between px-4 py-3 hover:bg-surface-hover">
                  <span className="text-[1.125rem] text-ink">{item.name}</span>
                  <button onClick={() => del(item.id)} disabled={delBusy === item.id}
                    className="text-[1.125rem] text-red-500 hover:text-red-600 disabled:opacity-50">
                    {delBusy === item.id ? "Deleting…" : "Delete"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
