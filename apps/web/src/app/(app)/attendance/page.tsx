"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { PageHeader, Card, Badge, EmptyState } from "@/components/ui";
import { toast } from "@/lib/toast";

interface AttRecord {
  id: number; date: string; checkIn: string | null; checkOut: string | null; status: string; note: string | null;
}

function fmt(dt: string | null) {
  if (!dt) return "—";
  return new Date(dt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}
function dur(cin: string | null, cout: string | null) {
  if (!cin || !cout) return null;
  const mins = Math.floor((new Date(cout).getTime() - new Date(cin).getTime()) / 60000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

const STATUS_TONE: Record<string, string> = {
  present: "bg-green-100 text-green-800",
  absent: "bg-red-100 text-red-800",
  half_day: "bg-yellow-100 text-yellow-800",
  wfh: "bg-blue-100 text-blue-800",
  holiday: "bg-purple-100 text-purple-800",
};

export default function AttendancePage() {
  const [today, setToday] = useState<AttRecord | null | "none">(null);
  const [history, setHistory] = useState<AttRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  async function loadToday() {
    try {
      const r = await apiJson<AttRecord | null>("/attendance/today");
      setToday(r ?? "none");
    } catch { setToday("none"); }
  }

  async function loadHistory() {
    try {
      const r = await apiJson<AttRecord[]>(`/attendance/my?month=${month}`);
      setHistory(r ?? []);
    } catch { setHistory([]); }
  }

  useEffect(() => { loadToday(); }, []);
  useEffect(() => { loadHistory(); }, [month]);

  async function checkIn() {
    setBusy(true);
    try { await apiJson("/attendance/check-in", { method: "POST", body: JSON.stringify({}) }); await loadToday(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  async function checkOut() {
    setBusy(true);
    try { await apiJson("/attendance/check-out", { method: "POST", body: JSON.stringify({}) }); await loadToday(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  const rec = today === "none" ? null : today;
  const checkedIn = !!rec?.checkIn;
  const checkedOut = !!rec?.checkOut;

  // Stats for current month
  const present = history.filter((r) => r.status === "present").length;
  const wfh = history.filter((r) => r.status === "wfh").length;
  const halfDay = history.filter((r) => r.status === "half_day").length;

  return (
    <div className="space-y-6">
      <PageHeader title="Attendance" subtitle="Mark your daily attendance" />

      {/* Check-in/out card */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[13px] text-ink-muted mb-1">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
            <div className="flex items-center gap-4 text-[15px]">
              <span className="text-ink-muted">Check-in: <span className="font-semibold text-ink">{fmt(rec?.checkIn ?? null)}</span></span>
              <span className="text-ink-muted">Check-out: <span className="font-semibold text-ink">{fmt(rec?.checkOut ?? null)}</span></span>
              {rec?.checkIn && rec?.checkOut && (
                <span className="text-ink-muted">Duration: <span className="font-semibold text-brand-600">{dur(rec.checkIn, rec.checkOut)}</span></span>
              )}
            </div>
          </div>
          <div className="flex gap-3">
            {!checkedIn && (
              <button onClick={checkIn} disabled={busy} className="rounded-xl bg-green-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-600 disabled:opacity-50 shadow-sm">
                {busy ? "…" : "Check In"}
              </button>
            )}
            {checkedIn && !checkedOut && (
              <button onClick={checkOut} disabled={busy} className="rounded-xl bg-red-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50 shadow-sm">
                {busy ? "…" : "Check Out"}
              </button>
            )}
            {checkedIn && checkedOut && (
              <span className="rounded-xl bg-green-50 border border-green-200 px-5 py-2.5 text-sm font-medium text-green-700">Done for today ✓</span>
            )}
          </div>
        </div>
      </Card>

      {/* Month stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4 text-center">
          <div className="text-2xl font-bold text-green-600">{present}</div>
          <div className="text-[12px] text-ink-muted mt-0.5">Present</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-2xl font-bold text-blue-600">{wfh}</div>
          <div className="text-[12px] text-ink-muted mt-0.5">WFH</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-2xl font-bold text-yellow-600">{halfDay}</div>
          <div className="text-[12px] text-ink-muted mt-0.5">Half Day</div>
        </Card>
      </div>

      {/* History */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-[16px] font-semibold text-ink">History</h2>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-border px-3 py-1.5 text-[13px] text-ink bg-card focus:outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        {history.length === 0 ? (
          <Card className="py-8"><EmptyState title="No records for this month" /></Card>
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-[13px]">
              <thead className="border-b border-border bg-surface-raised">
                <tr>
                  {["Date", "Check In", "Check Out", "Duration", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-medium text-ink-muted">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-raised/50">
                    <td className="px-4 py-3 font-medium text-ink">{new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" })}</td>
                    <td className="px-4 py-3 text-ink-muted">{fmt(r.checkIn)}</td>
                    <td className="px-4 py-3 text-ink-muted">{fmt(r.checkOut)}</td>
                    <td className="px-4 py-3 text-ink-muted">{dur(r.checkIn, r.checkOut) ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${STATUS_TONE[r.status] ?? "bg-gray-100 text-gray-700"}`}>{r.status.replace("_", " ")}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </div>
  );
}
