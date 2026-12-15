"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

interface HodScore {
  userId: number;
  userName: string;
  department: string;
  compositeScore: number | null;
  ratings: { parameterId: number; parameterName: string; score: number; weight: number }[];
}

export default function KraDirectorPage() {
  const [hods, setHods] = useState<HodScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<HodScore | null>(null);
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await apiJson<HodScore[]>("/kra/team-composite");
        setHods(data ?? []);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, []);

  function openRate(hod: HodScore) {
    setSelected(hod);
    const initial: Record<number, number> = {};
    hod.ratings.forEach((r) => { initial[r.parameterId] = r.score; });
    setRatings(initial);
    setMsg(null);
  }

  async function submitRatings() {
    if (!selected) return;
    setBusy(true); setMsg(null);
    try {
      await Promise.all(
        Object.entries(ratings).map(([paramId, score]) =>
          apiJson("/kra/rate", { method: "POST", body: JSON.stringify({ userId: selected.userId, parameterId: Number(paramId), score }) })
        )
      );
      setMsg("Ratings saved");
      const data = await apiJson<HodScore[]>("/kra/team-composite");
      setHods(data ?? []);
      setSelected(null);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-semibold text-ink">KRA — Rate HODs</h1>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["HOD", "Department", "Composite Score", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {hods.map((hod) => (
                <tr key={hod.userId} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 font-medium text-ink">{hod.userName}</td>
                  <td className="px-4 py-3 text-ink-secondary">{hod.department}</td>
                  <td className="px-4 py-3">
                    {hod.compositeScore != null ? (
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 rounded-full bg-surface overflow-hidden">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${hod.compositeScore}%` }} />
                        </div>
                        <span className="text-ink font-medium">{hod.compositeScore.toFixed(1)}</span>
                      </div>
                    ) : <span className="text-ink-muted">Not rated</span>}
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => openRate(hod)} className="text-xs font-medium text-brand-500 hover:underline">Rate</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {hods.length === 0 && <p className="py-10 text-center text-sm text-ink-muted">No HODs found</p>}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-lg rounded-card bg-card p-6 shadow-xl">
            <h2 className="mb-1 text-lg font-semibold text-ink">Rate {selected.userName}</h2>
            <p className="mb-4 text-sm text-ink-secondary">{selected.department}</p>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {selected.ratings.map((r) => (
                <div key={r.parameterId}>
                  <div className="flex justify-between text-sm">
                    <span className="text-ink">{r.parameterName}</span>
                    <span className="font-medium text-brand-500">{ratings[r.parameterId] ?? r.score}/100</span>
                  </div>
                  <input type="range" min={0} max={100} value={ratings[r.parameterId] ?? r.score}
                    onChange={(e) => setRatings((prev) => ({ ...prev, [r.parameterId]: Number(e.target.value) }))}
                    className="w-full" />
                  <div className="flex justify-between text-xs text-ink-muted">
                    <span>Weight: {r.weight}%</span>
                  </div>
                </div>
              ))}
              {selected.ratings.length === 0 && (
                <p className="text-sm text-ink-muted">No KRA parameters configured for this HOD.</p>
              )}
            </div>
            {msg && <p className="mt-2 text-xs text-ink-secondary">{msg}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setSelected(null)} className="rounded-lg border border-line px-4 py-2 text-sm text-ink-secondary hover:bg-surface-hover">Cancel</button>
              <button onClick={submitRatings} disabled={busy || selected.ratings.length === 0}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">
                {busy ? "Saving…" : "Save Ratings"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
