"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";
import { Button, Card, Input, Textarea, Field, PageHeader, EmptyState, Badge } from "@/components/ui";
import { KraIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Point = { id: number; pointText: string; weight: string | number; matrix?: string | null; target?: string | null };
type Rating = {
  kraPointId: number; achievement: string | null;
  selfRating: string | null; hodRating: string | null; hodRemark: string | null;
};
type Score = { selfScore: number | null; hodScore: number | null; finalScore: number | null; grade: string | null };

const GRADE_STYLE: Record<string, string> = {
  "Excellent": "bg-green-100 text-green-700 border-green-200",
  "Good": "bg-blue-100 text-blue-700 border-blue-200",
  "Average": "bg-yellow-100 text-yellow-700 border-yellow-200",
  "Needs Improvement": "bg-red-100 text-red-700 border-red-200",
};

export default function MyKraPage() {
  const [month, setMonth] = useState(currentMonth());
  const [points, setPoints] = useState<Point[]>([]);
  const [ratings, setRatings] = useState<Record<number, Rating>>({});
  const [score, setScore] = useState<Score | null>(null);
  const [saving, setSaving] = useState<number | null>(null);

  async function load() {
    const [pts, rows, sc] = await Promise.all([
      apiJson<Point[]>("/kra/points"),
      apiJson<Rating[]>(`/kra/self?month=${month}`),
      apiJson<Score>(`/kra/score?month=${month}`).catch(() => null),
    ]);
    setPoints(pts);
    const map: Record<number, Rating> = {};
    rows.forEach((r) => (map[r.kraPointId] = r));
    setRatings(map);
    setScore(sc);
  }
  useEffect(() => { load().catch((e) => toast.error(e.message)); }, [month]);

  async function save(pointId: number, achievement: string, selfRating: number) {
    setSaving(pointId);
    try {
      await apiJson("/kra/self", { method: "POST", body: JSON.stringify({ kraPointId: pointId, ratingMonth: month, achievement, selfRating }) });
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(null); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My KRA"
        subtitle="Monthly self-rating against your Key Result Areas"
        action={<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-10 w-[180px]" />}
      />

      {/* Score summary */}
      {score && (score.selfScore !== null || score.finalScore !== null) && (
        <div className="rounded-card border border-line bg-card p-4 flex flex-wrap gap-6 items-center">
          {score.selfScore !== null && (
            <div className="text-center">
              <div className="text-2xl font-bold text-ink">{score.selfScore}%</div>
              <div className="text-xs text-ink-muted mt-0.5">Self Score</div>
            </div>
          )}
          {score.hodScore !== null && (
            <div className="text-center">
              <div className="text-2xl font-bold text-brand-600">{score.hodScore}%</div>
              <div className="text-xs text-ink-muted mt-0.5">HOD Score</div>
            </div>
          )}
          {score.finalScore !== null && (
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{score.finalScore}%</div>
              <div className="text-xs text-ink-muted mt-0.5">Final (30/70)</div>
            </div>
          )}
          {score.grade && (
            <span className={`rounded-full border px-4 py-1 text-sm font-semibold ${GRADE_STYLE[score.grade] ?? ""}`}>
              {score.grade}
            </span>
          )}
        </div>
      )}

      {points.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<KraIcon size={38} />} title="No KRA points assigned to your role" /></Card>
      ) : (
        <div className="space-y-3">
          {points.map((p) => (
            <KraRow key={p.id} point={p} rating={ratings[p.id]} saving={saving === p.id} onSave={(a, s) => save(p.id, a, s)} />
          ))}
        </div>
      )}
    </div>
  );
}

function KraRow({ point, rating, saving, onSave }: { point: Point; rating?: Rating; saving: boolean; onSave: (achievement: string, score: number) => void; }) {
  const [ach, setAch] = useState(rating?.achievement ?? "");
  const [score, setScore] = useState<number>(Number(rating?.selfRating ?? 0));

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium text-ink">{point.pointText}</p>
          {(point.matrix || point.target) && (
            <p className="text-[12px] text-ink-muted">
              {point.matrix && <>Measure: {point.matrix}</>}
              {point.matrix && point.target && " · "}
              {point.target && <>Target: {point.target}</>}
            </p>
          )}
          <p className="text-[12px] text-ink-muted">Weight {Number(point.weight)}</p>
        </div>
        {rating?.hodRating != null && <Badge tone="success">HOD: {Number(rating.hodRating)}/100</Badge>}
      </div>

      <div className="mt-4 space-y-3">
        <Field label="Achievement details">
          <Textarea rows={2} value={ach} onChange={(e) => setAch(e.target.value)} />
        </Field>
        <div className="flex items-center gap-3">
          <Field label="Self rating (0–100)">
            <Input type="number" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-28" />
          </Field>
          <div className="ml-auto">
            <Button onClick={() => onSave(ach, score)} disabled={saving} size="sm">
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
        {rating?.hodRemark && <p className="rounded-lg bg-kpi px-3 py-2 text-[13px] text-ink-secondary">HOD remark: {rating.hodRemark}</p>}
      </div>
    </Card>
  );
}
