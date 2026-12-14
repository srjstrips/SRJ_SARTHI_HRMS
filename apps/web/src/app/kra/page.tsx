"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";

type Point = { id: number; pointText: string; weight: string | number };
type Rating = {
  kraPointId: number;
  achievement: string | null;
  selfRating: string | null;
  hodRating: string | null;
  hodRemark: string | null;
};

export default function MyKraPage() {
  const [month, setMonth] = useState(currentMonth());
  const [points, setPoints] = useState<Point[]>([]);
  const [ratings, setRatings] = useState<Record<number, Rating>>({});
  const [saving, setSaving] = useState<number | null>(null);

  async function load() {
    const [pts, rows] = await Promise.all([
      apiJson<Point[]>("/kra/points"),
      apiJson<Rating[]>(`/kra/self?month=${month}`),
    ]);
    setPoints(pts);
    const map: Record<number, Rating> = {};
    rows.forEach((r) => (map[r.kraPointId] = r));
    setRatings(map);
  }

  useEffect(() => {
    load().catch((e) => alert(e.message));
  }, [month]);

  async function save(pointId: number, achievement: string, selfRating: number) {
    setSaving(pointId);
    try {
      await apiJson("/kra/self", {
        method: "POST",
        body: JSON.stringify({
          kraPointId: pointId,
          ratingMonth: month,
          achievement,
          selfRating,
        }),
      });
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setSaving(null);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My KRA</h1>
        <input
          type="month"
          className="rounded border px-3 py-1 text-sm"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>

      {points.length === 0 ? (
        <p className="mt-6 text-slate-500">No KRA points assigned to your role.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {points.map((p) => {
            const r = ratings[p.id];
            return (
              <KraRow
                key={p.id}
                point={p}
                rating={r}
                saving={saving === p.id}
                onSave={(ach, score) => save(p.id, ach, score)}
              />
            );
          })}
        </div>
      )}
    </main>
  );
}

function KraRow({
  point,
  rating,
  saving,
  onSave,
}: {
  point: Point;
  rating?: Rating;
  saving: boolean;
  onSave: (achievement: string, score: number) => void;
}) {
  const [ach, setAch] = useState(rating?.achievement ?? "");
  const [score, setScore] = useState<number>(Number(rating?.selfRating ?? 0));

  return (
    <div className="rounded border border-slate-200 p-4">
      <p className="font-medium">{point.pointText}</p>
      <p className="text-xs text-slate-500">Weight {Number(point.weight)}</p>
      <textarea
        className="mt-3 w-full rounded border px-3 py-2 text-sm"
        rows={2}
        placeholder="Achievement details"
        value={ach}
        onChange={(e) => setAch(e.target.value)}
      />
      <div className="mt-2 flex items-center gap-3">
        <label className="text-sm text-slate-600">Self rating</label>
        <input
          type="number"
          min={0}
          max={100}
          className="w-20 rounded border px-2 py-1 text-sm"
          value={score}
          onChange={(e) => setScore(Number(e.target.value))}
        />
        <span className="text-xs text-slate-500">/ 100</span>
        <button
          onClick={() => onSave(ach, score)}
          disabled={saving}
          className="ml-auto rounded bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      {rating?.hodRating != null && (
        <div className="mt-3 rounded bg-emerald-50 p-2 text-xs text-emerald-800">
          HOD rated: {Number(rating.hodRating)}/100
          {rating.hodRemark && <> · {rating.hodRemark}</>}
        </div>
      )}
    </div>
  );
}
