import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, Dimensions,
} from "react-native";
import { api } from "../api/client";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

interface SecurityLog {
  id: number; eventType: string; username: string | null;
  ip: string | null; detail: string | null; createdAt: string;
}
interface Summary { last24h: { failedLogins: number; rateLimitHits: number; otpBlocked: number } }

const EVENT_COLOR: Record<string, string> = {
  failed_login: "#DC2626", rate_limit_hit: "#D97706", suspicious_activity: "#DC2626", otp_blocked: "#EA580C",
};
const EVENT_BG: Record<string, string> = {
  failed_login: "#FEE2E2", rate_limit_hit: "#FEF3C7", suspicious_activity: "#FEE2E2", otp_blocked: "#FFEDD5",
};

export default function SecurityScreen() {
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [logsData, sumData] = await Promise.all([
          api<SecurityLog[]>("/security/logs"),
          api<Summary>("/security/summary"),
        ]);
        setLogs(logsData ?? []);
        setSummary(sumData);
      } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
    })();
  }, []);

  const eventTypes = [...new Set(logs.map((l) => l.eventType))];
  const filtered = filter ? logs.filter((l) => l.eventType === filter) : logs;

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#FF8703" size="large" /></View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {err ? <Text style={{ color: "#DC2626", marginBottom: 12 }}>{err}</Text> : null}
          {/* Summary cards */}
          {summary && (
            <View style={styles.summaryRow}>
              {[
                { label: "Failed logins (24h)", value: summary.last24h.failedLogins, color: "#DC2626" },
                { label: "Rate-limit hits (24h)", value: summary.last24h.rateLimitHits, color: "#D97706" },
                { label: "OTP blocked (24h)", value: summary.last24h.otpBlocked, color: "#EA580C" },
                { label: "Events loaded", value: logs.length, color: "#2563EB" },
              ].map((s) => (
                <View key={s.label} style={styles.summaryCard}>
                  <Text style={[styles.summaryNum, { color: s.color }]}>{s.value}</Text>
                  <Text style={styles.summaryLabel}>{s.label}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Event type filter */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar}>
            <TouchableOpacity style={[styles.filterChip, !filter && styles.filterChipActive]} onPress={() => setFilter("")}>
              <Text style={[styles.filterChipText, !filter && { color: "#fff" }]}>All</Text>
            </TouchableOpacity>
            {eventTypes.map((e) => (
              <TouchableOpacity key={e} style={[styles.filterChip, filter === e && styles.filterChipActive]} onPress={() => setFilter(e)}>
                <Text style={[styles.filterChipText, filter === e && { color: "#fff" }]}>{e.replace(/_/g, " ")}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Logs */}
          {filtered.map((log) => (
            <View key={log.id} style={styles.logCard}>
              <View style={styles.logHeader}>
                <View style={[styles.eventBadge, { backgroundColor: EVENT_BG[log.eventType] ?? "#F3F4F6" }]}>
                  <Text style={[styles.eventText, { color: EVENT_COLOR[log.eventType] ?? "#6B7280" }]}>
                    {log.eventType.replace(/_/g, " ")}
                  </Text>
                </View>
                <Text style={styles.logTime}>
                  {new Date(log.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                </Text>
              </View>
              {log.username ? <Text style={styles.logUser}>👤 @{log.username}</Text> : null}
              <Text style={styles.logIp}>🌐 {log.ip ?? "—"}</Text>
              {log.detail ? <Text style={styles.logDetails}>{log.detail}</Text> : null}
            </View>
          ))}

          {filtered.length === 0 && (
            <View style={styles.center}><Text style={styles.emptyText}>No logs found</Text></View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: sc(24) },
  emptyText: { fontSize: sc(14), color: "#6B7280" },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", gap: sc(10), marginBottom: sc(16) },
  summaryCard: {
    flex: 1, minWidth: (width - sc(48)) / 2,
    backgroundColor: "#fff", borderRadius: sc(14), padding: sc(14),
    alignItems: "center", borderWidth: 1, borderColor: "#F3F4F6",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(6), elevation: 2,
  },
  summaryNum: { fontSize: sc(26), fontWeight: "700" },
  summaryLabel: { fontSize: sc(11), color: "#6B7280", marginTop: 2, textAlign: "center" },
  filterBar: { marginBottom: sc(14) },
  filterChip: {
    borderRadius: sc(16), paddingHorizontal: sc(12), paddingVertical: sc(6),
    backgroundColor: "#F3F4F6", marginRight: sc(8), borderWidth: 1, borderColor: "#E5E7EB",
  },
  filterChipActive: { backgroundColor: "#FF8703", borderColor: "#FF8703" },
  filterChipText: { fontSize: sc(12), color: "#374151", fontWeight: "500" },
  logCard: {
    backgroundColor: "#fff", borderRadius: sc(14), padding: sc(14),
    marginBottom: sc(10), borderWidth: 1, borderColor: "#F3F4F6",
  },
  logHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: sc(8) },
  eventBadge: { borderRadius: sc(10), paddingHorizontal: sc(10), paddingVertical: sc(4) },
  eventText: { fontSize: sc(11), fontWeight: "600" },
  logTime: { fontSize: sc(11), color: "#6B7280" },
  logUser: { fontSize: sc(13), color: "#374151", marginBottom: sc(3) },
  logIp: { fontSize: sc(12), color: "#6B7280", marginBottom: sc(3) },
  logDetails: { fontSize: sc(12), color: "#9CA3AF", fontStyle: "italic" },
});
