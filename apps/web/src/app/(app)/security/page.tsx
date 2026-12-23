"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

interface SecurityLog {
  id: number;
  eventType: string;
  username: string | null;
  ip: string | null;
  detail: string | null;
  createdAt: string;
}

interface Summary {
  last24h: { failedLogins: number; rateLimitHits: number; otpBlocked: number };
}

const EVENT_COLORS: Record<string, string> = {
  failed_login: "bg-red-50 text-red-600",
  rate_limit_hit: "bg-yellow-50 text-yellow-700",
  suspicious_activity: "bg-red-100 text-red-700",
  otp_blocked: "bg-orange-50 text-orange-700",
};

export default function SecurityPage() {
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [eventFilter, setEventFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [logsData, sumData] = await Promise.all([
          apiJson<SecurityLog[]>("/security/logs"),
          apiJson<Summary>("/security/summary"),
        ]);
        setLogs(logsData ?? []);
        setSummary(sumData);
      } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
    })();
  }, []);

  const filtered = eventFilter ? logs.filter((l) => l.eventType === eventFilter) : logs;
  const eventTypes = [...new Set(logs.map((l) => l.eventType))];

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-[1.5rem] font-semibold text-ink">Security Logs</h1>

      {err && <p className="text-[1.125rem] text-red-500">{err}</p>}

      {summary && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Failed logins (24h)", value: summary.last24h.failedLogins, color: "text-red-600" },
            { label: "Rate-limit hits (24h)", value: summary.last24h.rateLimitHits, color: "text-yellow-600" },
            { label: "OTP blocked (24h)", value: summary.last24h.otpBlocked, color: "text-orange-600" },
            { label: "Events loaded", value: logs.length, color: "text-ink" },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-card border border-line bg-card p-4">
              <p className="text-[1.125rem] text-ink-muted">{label}</p>
              <p className={`text-[1.5rem] font-bold ${color}`}>{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-3">
        <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-line bg-card px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500">
          <option value="">All Events</option>
          {eventTypes.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-[1.125rem]">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Time", "Event", "Username", "IP Address", "Details"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 text-[1.125rem] text-ink-muted whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[1.125rem] font-medium ${EVENT_COLORS[log.eventType] ?? "bg-surface text-ink-secondary"}`}>
                      {log.eventType.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{log.username ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-[1.125rem] text-ink-secondary">{log.ip ?? "—"}</td>
                  <td className="px-4 py-3 text-[1.125rem] text-ink-muted max-w-xs truncate">{log.detail ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <p className="py-10 text-center text-[1.125rem] text-ink-muted">No logs found</p>}
        </div>
      )}
    </div>
  );
}
