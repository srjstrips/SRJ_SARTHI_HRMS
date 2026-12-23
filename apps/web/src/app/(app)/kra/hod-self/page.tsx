"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";
import { Button, Card, Input, Field, PageHeader, EmptyState, Badge } from "@/components/ui";
import { KraIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Point = { id: number; pointText: string; weight: string | number; matrix?: string | null; target?: string | null };
type HodRating = { kraPointId: number; selfRating: string | null; directorRating: string | null };
type Score = { selfScore: number | null; directorScore: number | null; finalScore: number | null; grade: string | null };

const GRADE_STYLE: Record<string, string> = {
  "Excellent": "bg-green-100 text-green-700 border-green-200",
  "Good": "bg-blue-100 text-blue-700 border-blue-200",
  "Average": "bg-yellow-100 text-yellow-700 border-yellow-200",
  "Needs Improvement": "bg-red-100 text-red-700 border-red-200",
};

export default function HodSelfKraPage() {
  const [month, setMonth] = useState(currentMonth());
  const [points, setPoints] = useState<Point[]>([]);
  const [ratings, setRatings] = useState<Record<number, HodRating>>({});
  const [score, setScore] = useState<Score | null>(null);
  const [saving, setSaving] = useState<number | null>(null);

  async function load() {
    const [pts, rows, sc] = await Promise.all([
      apiJson<Point[]>("/kra/points"),
      apiJson<HodRating[]>(`/kra/hod-self?month=${month}`).catch(() => [] as HodRating[]),
      apiJson<Score>(`/kra/hod-self/score?month=${month}`).catch(() => null),
    ]);
    setPoints(pts);
    const map: Record<number, HodRating> = {};
    rows.forEach((r) => (map[r.kraPointId] = r));
    setRatings(map);
    setScore(sc);
  }

  useEffect(() => { load().catch((e) => toast.error(e.message)); }, [month]);

  async function save(pointId: number, selfRating: number) {
    setSaving(pointId);
    try {
      await apiJson("/kra/hod-self", {
        method: "POST",
        body: JSON.stringify({ kraPointId: pointId, ratingMonth: month, selfRating }),
      });
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(null); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My KRA (HOD Self)"
        subtitle="HOD apna monthly self-assessment — Director review karega"
        action={<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-10 w-[180px]" />}
      />

      {/* Score summary */}
      {score && score.selfScore !== null && (
        <div className="rounded-card border border-line bg-card p-4 flex flex-wrap gap-6 items-center">
          <div className="text-center">
            <div className="text-[1.5rem] font-bold text-ink">{score.selfScore}%</div>
            <div className="text-[1.125rem] text-ink-muted mt-0.5">Self Score</div>
          </div>
          {score.directorScore !== null && (
            <div className="text-center">
              <div className="text-[1.5rem] font-bold text-brand-600">{score.directorScore}%</div>
              <div className="text-[1.125rem] text-ink-muted mt-0.5">Director Score</div>
            </div>
          )}
          {score.finalScore !== null && (
            <div className="text-center">
              <div className="text-[1.5rem] font-bold text-green-600">{score.finalScore}%</div>
              <div className="text-[1.125rem] text-ink-muted mt-0.5">Final (30/70)</div>
            </div>
          )}
          {score.grade && (
            <span className={`rounded-full border px-4 py-1 text-[1.125rem] font-semibold ${GRADE_STYLE[score.grade] ?? ""}`}>
              {score.grade}
            </span>
          )}
        </div>
      )}

      {points.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<KraIcon size={38} />} title="No KRA points assigned" /></Card>
      ) : (
        <div className="space-y-3">
          {points.map((p) => {
            const r = ratings[p.id];
            return (
              <HodKraRow
                key={p.id}
                point={p}
                rating={r}
                saving={saving === p.id}
                onSave={(s) => save(p.id, s)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function HodKraRow({ point, rating, saving, onSave }: {
  point: Point;
  rating?: HodRating;
  saving: boolean;
  onSave: (score: number) => void;
}) {
  const [score, setScore] = useState<number>(Number(rating?.selfRating ?? 0));

  useEffect(() => { setScore(Number(rating?.selfRating ?? 0)); }, [rating]);

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-ink">{point.pointText}</p>
          {(point.matrix || point.target) && (
            <p className="text-[1.125rem] text-ink-muted">
              {point.matrix && <>Measure: {point.matrix}</>}
              {point.matrix && point.target && " · "}
              {point.target && <>Target: {point.target}</>}
            </p>
          )}
          <p className="text-[1.125rem] text-ink-muted">Weight {Number(point.weight)}</p>
        </div>
        {rating?.directorRating != null && (
          <Badge tone="success">Director: {Number(rating.directorRating)}/100</Badge>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Field label="Self rating (0–100)">
          <Input
            type="number" min={0} max={100}
            value={score}
            onChange={(e) => setScore(Number(e.target.value))}
            className="w-28"
          />
        </Field>
        <div className="ml-auto">
          <Button onClick={() => onSave(score)} disabled={saving} size="sm">
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
