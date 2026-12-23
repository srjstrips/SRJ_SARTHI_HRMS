"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";
import { toast } from "@/lib/toast";

interface KraPoint { id: number; pointText: string; weight: string | number; target?: string | null; }
interface HodRating { kraPointId: number; selfRating: string | null; directorRating: string | null; }
interface HodEntry {
  hod: { id: number; name: string; department: { name: string } | null };
  ratings: HodRating[];
  score: { selfScore: number | null; directorScore: number | null; finalScore: number | null; grade: string | null };
}

const GRADE_STYLE: Record<string, string> = {
  "Excellent": "bg-green-100 text-green-700",
  "Good": "bg-blue-100 text-blue-700",
  "Average": "bg-yellow-100 text-yellow-700",
  "Needs Improvement": "bg-red-100 text-red-700",
};

export default function KraDirectorPage() {
  const [month, setMonth] = useState(currentMonth());
  const [hods, setHods] = useState<HodEntry[]>([]);
  const [points, setPoints] = useState<KraPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<HodEntry | null>(null);
  const [draftRatings, setDraftRatings] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [data, pts] = await Promise.all([
        apiJson<HodEntry[]>(`/kra/director-hod-view?month=${month}`),
        apiJson<KraPoint[]>("/kra/points"),
      ]);
      setHods(data ?? []);
      setPoints(pts ?? []);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [month]);

  function openRate(entry: HodEntry) {
    setSelected(entry);
    const initial: Record<number, number> = {};
    entry.ratings.forEach((r) => {
      if (r.directorRating != null) initial[r.kraPointId] = Number(r.directorRating);
      else if (r.selfRating != null) initial[r.kraPointId] = Number(r.selfRating);
    });
    setDraftRatings(initial);
  }

  async function saveRatings() {
    if (!selected) return;
    setBusy(true);
    try {
      await Promise.all(
        Object.entries(draftRatings).map(([kraPointId, directorRating]) =>
          apiJson("/kra/director-hod-rating", {
            method: "POST",
            body: JSON.stringify({
              hodUserId: selected.hod.id,
              kraPointId: Number(kraPointId),
              ratingMonth: month,
              directorRating,
            }),
          })
        )
      );
      await load();
      setSelected(null);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[1.5rem] font-semibold text-ink">KRA — Rate HODs</h1>
        <input
          type="month" value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-[1.125rem]">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["HOD", "Department", "Self Score", "Director Score", "Final (30/70)", "Grade", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[1.125rem] font-semibold uppercase tracking-wide text-ink-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {hods.map((entry) => (
                <tr key={entry.hod.id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 font-medium text-ink">{entry.hod.name}</td>
                  <td className="px-4 py-3 text-ink-secondary">{entry.hod.department?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-secondary">{entry.score.selfScore ?? "—"}</td>
                  <td className="px-4 py-3 text-ink-secondary">{entry.score.directorScore ?? "—"}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{entry.score.finalScore ?? "—"}</td>
                  <td className="px-4 py-3">
                    {entry.score.grade ? (
                      <span className={`rounded-full px-2 py-0.5 text-[1.125rem] font-medium ${GRADE_STYLE[entry.score.grade] ?? ""}`}>
                        {entry.score.grade}
                      </span>
                    ) : <span className="text-ink-muted text-[1.125rem]">Not rated</span>}
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => openRate(entry)} className="text-[1.125rem] font-medium text-brand-500 hover:underline">Rate</button>
                  </td>
                </tr>
              ))}
              {hods.length === 0 && (
                <tr><td colSpan={7} className="py-10 text-center text-[1.125rem] text-ink-muted">No HODs found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Rating modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-lg rounded-card bg-card p-6 shadow-xl">
            <h2 className="mb-1 text-[1.125rem] font-semibold text-ink">Rate {selected.hod.name}</h2>
            <p className="mb-4 text-[1.125rem] text-ink-secondary">{selected.hod.department?.name} · {month}</p>
            <div className="space-y-4 max-h-80 overflow-y-auto">
              {points.map((pt) => {
                const existing = selected.ratings.find((r) => r.kraPointId === pt.id);
                const val = draftRatings[pt.id] ?? (existing?.directorRating ? Number(existing.directorRating) : 0);
                return (
                  <div key={pt.id}>
                    <div className="flex justify-between text-[1.125rem] mb-1">
                      <span className="text-ink">{pt.pointText}</span>
                      {pt.target && <span className="ml-2 text-[1.125rem] text-ink-muted">Target: {pt.target}</span>}
                      <div className="flex gap-3 text-[1.125rem] text-ink-muted">
                        {existing?.selfRating != null && <span>Self: {Number(existing.selfRating)}</span>}
                        <span className="font-semibold text-brand-500">{val}/100</span>
                      </div>
                    </div>
                    <input
                      type="range" min={0} max={100} value={val}
                      onChange={(e) => setDraftRatings((prev) => ({ ...prev, [pt.id]: Number(e.target.value) }))}
                      className="w-full accent-brand-500"
                    />
                    <div className="flex justify-between text-[1.125rem] text-ink-muted mt-0.5">
                      <span>Weight: {Number(pt.weight)}</span>
                    </div>
                  </div>
                );
              })}
              {points.length === 0 && <p className="text-[1.125rem] text-ink-muted">No KRA points configured.</p>}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setSelected(null)} className="rounded-lg border border-line px-4 py-2 text-[1.125rem] text-ink-secondary hover:bg-surface-hover">Cancel</button>
              <button onClick={saveRatings} disabled={busy || points.length === 0}
                className="rounded-lg bg-brand-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-brand-600 disabled:opacity-50">
                {busy ? "Saving…" : "Save Ratings"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
