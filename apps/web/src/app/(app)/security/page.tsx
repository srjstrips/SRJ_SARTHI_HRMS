"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

interface SecurityLog {
  id: number;
  eventType: string;
  userId: number | null;
  ipAddress: string;
  details: string;
  createdAt: string;
  user?: { name: string; username: string };
}

interface Summary {
  failedLogins: number;
  lockedAccounts: number;
  suspiciousIps: number;
  total: number;
}

const EVENT_COLORS: Record<string, string> = {
  LOGIN_SUCCESS: "bg-green-50 text-green-700",
  LOGIN_FAILED: "bg-red-50 text-red-600",
  ACCOUNT_LOCKED: "bg-red-100 text-red-700",
  OTP_SENT: "bg-blue-50 text-blue-700",
  OTP_VERIFIED: "bg-green-50 text-green-700",
  OTP_FAILED: "bg-yellow-50 text-yellow-700",
  LOGOUT: "bg-surface text-ink-secondary",
};

export default function SecurityPage() {
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [eventFilter, setEventFilter] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [logsData, sumData] = await Promise.all([
          apiJson<{ items: SecurityLog[] }>("/security/logs"),
          apiJson<Summary>("/security/summary"),
        ]);
        setLogs(logsData.items ?? []);
        setSummary(sumData);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, []);

  const filtered = eventFilter ? logs.filter((l) => l.eventType === eventFilter) : logs;
  const eventTypes = [...new Set(logs.map((l) => l.eventType))];

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-semibold text-ink">Security Logs</h1>

      {summary && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Failed Logins (24h)", value: summary.failedLogins, color: "text-red-600" },
            { label: "Locked Accounts", value: summary.lockedAccounts, color: "text-red-500" },
            { label: "Suspicious IPs", value: summary.suspiciousIps, color: "text-yellow-600" },
            { label: "Total Events", value: summary.total, color: "text-ink" },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-card border border-line bg-card p-4">
              <p className="text-xs text-ink-muted">{label}</p>
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-3">
        <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500">
          <option value="">All Events</option>
          {eventTypes.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="py-20 text-center text-ink-muted">Loading…</div>
      ) : (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Time", "Event", "User", "IP Address", "Details"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${EVENT_COLORS[log.eventType] ?? "bg-surface text-ink-secondary"}`}>
                      {log.eventType}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{log.user ? `${log.user.name} (@${log.user.username})` : "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-secondary">{log.ipAddress ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-ink-muted max-w-xs truncate">{log.details ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <p className="py-10 text-center text-sm text-ink-muted">No logs found</p>}
        </div>
      )}
    </div>
  );
}
