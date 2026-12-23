"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";
import { Button, Card, Input, Field, PageHeader, EmptyState } from "@/components/ui";
import { KraIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Pending = {
  id: number; empUserId: number; kraPointId: number; ratingMonth: string;
  achievement: string | null; selfRating: string | null;
  kraPoint: { pointText: string };
  empUser: { id: number; name: string };
};

export default function TeamKraPage() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<Pending[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() { setRows(await apiJson<Pending[]>(`/kra/team-pending?month=${month}`)); }
  useEffect(() => { load().catch((e) => toast.error(e.message)); }, [month]);

  async function rate(row: Pending, score: number, remark: string) {
    setBusy(row.id);
    try {
      await apiJson("/kra/hod-rating", { method: "POST", body: JSON.stringify({
        empUserId: row.empUserId, kraPointId: row.kraPointId, ratingMonth: row.ratingMonth, hodRating: score, hodRemark: remark,
      })});
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team KRA — pending"
        subtitle="Rate your team members' monthly self-ratings"
        action={<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-10 w-[180px]" />}
      />

      {rows.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<KraIcon size={38} />} title="Nothing pending for this month" /></Card>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => <PendingRow key={r.id} row={r} busy={busy === r.id} onRate={rate} />)}
        </div>
      )}
    </div>
  );
}

function PendingRow({ row, busy, onRate }: { row: Pending; busy: boolean; onRate: (r: Pending, score: number, remark: string) => void; }) {
  const [score, setScore] = useState<number>(Number(row.selfRating ?? 0));
  const [remark, setRemark] = useState("");

  return (
    <Card className="p-5">
      <p className="font-medium text-ink">{row.kraPoint.pointText}</p>
      <p className="mt-1 text-[1.125rem] text-ink-muted">{row.empUser?.name ?? `Employee #${row.empUserId}`} · self {Number(row.selfRating)}/100</p>
      {row.achievement && <p className="mt-2 rounded-lg bg-kpi px-3 py-2 text-[1.125rem]">{row.achievement}</p>}
      <div className="mt-3 flex items-end gap-3">
        <Field label="HOD rating">
          <Input type="number" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-24" />
        </Field>
        <Field label="Remark (optional)">
          <Input value={remark} onChange={(e) => setRemark(e.target.value)} />
        </Field>
        <Button onClick={() => onRate(row, score, remark)} disabled={busy} size="sm">{busy ? "…" : "Save"}</Button>
      </div>
    </Card>
  );
}
