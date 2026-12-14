"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { currentMonth } from "@sarthi/shared";

type Pending = {
  id: number;
  empUserId: number;
  kraPointId: number;
  ratingMonth: string;
  achievement: string | null;
  selfRating: string | null;
  kraPoint: { pointText: string };
};

export default function TeamKraPage() {
  const [month, setMonth] = useState(currentMonth());
  const [rows, setRows] = useState<Pending[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() {
    const data = await apiJson<Pending[]>(`/kra/team-pending?month=${month}`);
    setRows(data);
  }

  useEffect(() => {
    load().catch((e) => alert(e.message));
  }, [month]);

  async function rate(row: Pending, score: number, remark: string) {
    setBusy(row.id);
    try {
      await apiJson("/kra/hod-rating", {
        method: "POST",
        body: JSON.stringify({
          empUserId: row.empUserId,
          kraPointId: row.kraPointId,
          ratingMonth: row.ratingMonth,
          hodRating: score,
          hodRemark: remark,
        }),
      });
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Team KRA — pending</h1>
        <input
          type="month"
          className="rounded border px-3 py-1 text-sm"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 text-slate-500">Nothing pending for this month.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {rows.map((r) => (
            <PendingRow key={r.id} row={r} busy={busy === r.id} onRate={rate} />
          ))}
        </div>
      )}
    </main>
  );
}

function PendingRow({
  row,
  busy,
  onRate,
}: {
  row: Pending;
  busy: boolean;
  onRate: (r: Pending, score: number, remark: string) => void;
}) {
  const [score, setScore] = useState<number>(Number(row.selfRating ?? 0));
  const [remark, setRemark] = useState("");

  return (
    <div className="rounded border border-slate-200 p-4">
      <p className="font-medium">{row.kraPoint.pointText}</p>
      <p className="mt-1 text-xs text-slate-500">
        Employee #{row.empUserId} · self {Number(row.selfRating)}/100
      </p>
      {row.achievement && (
        <p className="mt-2 rounded bg-slate-50 p-2 text-sm">{row.achievement}</p>
      )}
      <div className="mt-3 flex items-center gap-3">
        <label className="text-sm text-slate-600">HOD rating</label>
        <input
          type="number"
          min={0}
          max={100}
          className="w-20 rounded border px-2 py-1 text-sm"
          value={score}
          onChange={(e) => setScore(Number(e.target.value))}
        />
        <input
          className="flex-1 rounded border px-2 py-1 text-sm"
          placeholder="Remark (optional)"
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
        />
        <button
          onClick={() => onRate(row, score, remark)}
          disabled={busy}
          className="rounded bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-50"
        >
          {busy ? "…" : "Save"}
        </button>
      </div>
    </div>
  );
}
