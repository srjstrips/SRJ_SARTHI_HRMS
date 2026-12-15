"use client";
import { useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";

interface TrainingFeedback {
  id: number;
  employeeName: string;
  trainingTitle: string;
  rating: number;
  feedback: string;
  completedAt: string;
  source: string;
  employee?: { name: string };
}

export default function TrainingPage() {
  const [feedbacks, setFeedbacks] = useState<TrainingFeedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [importBusy, setImportBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<{ items: TrainingFeedback[] }>("/training");
      setFeedbacks(data.items ?? []);
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/training/import", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        body: form,
      });
      if (!res.ok) throw new Error("Import failed");
      await load();
    } catch (err) { alert((err as Error).message); } finally {
      setImportBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function Stars({ rating }: { rating: number }) {
    return (
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((s) => (
          <svg key={s} width="14" height="14" viewBox="0 0 24 24" fill={s <= rating ? "#f59e0b" : "none"} stroke="#f59e0b" strokeWidth="1.5">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
        ))}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-ink">Training Feedback</h1>
        <label className={`cursor-pointer rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-hover ${importBusy ? "opacity-50 pointer-events-none" : ""}`}>
          {importBusy ? "Importing…" : "Import Excel"}
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImport} />
        </label>
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : feedbacks.length === 0 ? (
        <div className="py-20 text-center text-ink-muted">No training feedback yet</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Training", "Employee", "Rating", "Feedback", "Date", "Source"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {feedbacks.map((f) => (
                <tr key={f.id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 font-medium text-ink">{f.trainingTitle}</td>
                  <td className="px-4 py-3 text-ink-secondary">{f.employee?.name ?? f.employeeName}</td>
                  <td className="px-4 py-3"><Stars rating={f.rating} /></td>
                  <td className="px-4 py-3 text-ink-secondary max-w-xs truncate">{f.feedback}</td>
                  <td className="px-4 py-3 text-ink-muted">{new Date(f.completedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-surface px-2 py-0.5 text-xs capitalize text-ink-secondary">{f.source}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
