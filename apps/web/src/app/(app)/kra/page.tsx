"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";
import { Button, Input, Textarea, Field } from "@/components/ui";
import { CARD, Chip, PageTitle, Empty } from "@/components/kit";
import { toast } from "@/lib/toast";

type Point = { id: number; pointText: string; weight: string | number; matrix?: string | null; target?: string | null };
type Rating = {
  kraPointId: number; achievement: string | null;
  selfRating: string | null; hodRating: string | null; hodRemark: string | null;
};
type Score = { selfScore: number | null; hodScore: number | null; finalScore: number | null; grade: string | null };

const GRADE_STYLE: Record<string, string> = {
  "Excellent": "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]",
  "Good": "bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]",
  "Average": "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  "Needs Improvement": "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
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
      <PageTitle title="My KRA" subtitle="Your monthly work goals. Write what you did and give yourself marks out of 100.">
        <label className="block">
          <span className="mb-1 block text-[1.0625rem] font-bold">Month</span>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-[220px]" />
        </label>
      </PageTitle>

      {/* Score summary */}
      {score && (score.selfScore !== null || score.finalScore !== null) && (
        <div className={`${CARD} flex flex-wrap items-center gap-8 p-5`}>
          {score.selfScore !== null && (
            <div className="text-center">
              <div className="text-[2rem] font-bold">{score.selfScore}%</div>
              <div className="text-[1.0625rem] text-ink-muted mt-0.5">My score</div>
            </div>
          )}
          {score.hodScore !== null && (
            <div className="text-center">
              <div className="text-[2rem] font-bold text-brand-600">{score.hodScore}%</div>
              <div className="text-[1.0625rem] text-ink-muted mt-0.5">HOD score</div>
            </div>
          )}
          {score.finalScore !== null && (
            <div className="text-center">
              <div className="text-[2rem] font-bold text-success">{score.finalScore}%</div>
              <div className="text-[1.0625rem] text-ink-muted mt-0.5">Final score</div>
            </div>
          )}
          {score.grade && (
            <span className={`rounded-full border px-4 py-1.5 text-[1.0625rem] font-bold ${GRADE_STYLE[score.grade] ?? ""}`}>
              {score.grade}
            </span>
          )}
        </div>
      )}

      {points.length === 0 ? (
        <div className={`${CARD} p-6`}><Empty title="No goals assigned to your role yet" /></div>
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
    <div className={`${CARD} p-5`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[1.25rem] font-bold">{point.pointText}</p>
          {(point.matrix || point.target) && (
            <p className="text-[1.0625rem] text-ink-muted">
              {point.matrix && <>Measure: {point.matrix}</>}
              {point.matrix && point.target && " · "}
              {point.target && <>Target: {point.target}</>}
            </p>
          )}
          <p className="text-[1.0625rem] text-ink-muted">Weight {Number(point.weight)}</p>
        </div>
        {rating?.hodRating != null && <Chip tone="success">HOD: {Number(rating.hodRating)}/100</Chip>}
      </div>

      <div className="mt-4 space-y-3">
        <Field label="What did you achieve?">
          <Textarea rows={2} value={ach} onChange={(e) => setAch(e.target.value)} />
        </Field>
        <div className="flex items-center gap-3">
          <Field label="My marks (0–100)">
            <Input type="number" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-32" />
          </Field>
          <div className="ml-auto">
            <Button onClick={() => onSave(ach, score)} disabled={saving} size="lg">
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
        {rating?.hodRemark && <p className="rounded-[12px] bg-[#F5F5F4] px-4 py-3 text-[1.0625rem]">HOD remark: {rating.hodRemark}</p>}
      </div>
    </div>
  );
}
