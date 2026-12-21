import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, Dimensions,
} from "react-native";
import { api } from "../api/client";

const { width } = Dimensions.get("window");
const sc = (n: number) => Math.round((width / 375) * n);

interface SecurityLog {
  id: number; eventType: string; userId: number | null;
  ipAddress: string; details: string; createdAt: string;
  user?: { name: string; username: string };
}
interface Summary { failedLogins: number; lockedAccounts: number; suspiciousIps: number; total: number; }

const EVENT_COLOR: Record<string, string> = {
  LOGIN_SUCCESS: "#16A34A", LOGIN_FAILED: "#DC2626", ACCOUNT_LOCKED: "#DC2626",
  OTP_SENT: "#2563EB", OTP_VERIFIED: "#16A34A", OTP_FAILED: "#D97706", LOGOUT: "#6B7280",
};
const EVENT_BG: Record<string, string> = {
  LOGIN_SUCCESS: "#DCFCE7", LOGIN_FAILED: "#FEE2E2", ACCOUNT_LOCKED: "#FEE2E2",
  OTP_SENT: "#DBEAFE", OTP_VERIFIED: "#DCFCE7", OTP_FAILED: "#FEF3C7", LOGOUT: "#F3F4F6",
};

export default function SecurityScreen() {
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [logsData, sumData] = await Promise.all([
          api<{ items: SecurityLog[] }>("/security/logs"),
          api<Summary>("/security/summary"),
        ]);
        setLogs(logsData.items ?? []);
        setSummary(sumData);
      } catch { } finally { setLoading(false); }
    })();
  }, []);

  const eventTypes = [...new Set(logs.map((l) => l.eventType))];
  const filtered = filter ? logs.filter((l) => l.eventType === filter) : logs;

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#EA580C" size="large" /></View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {/* Summary cards */}
          {summary && (
            <View style={styles.summaryRow}>
              {[
                { label: "Failed Logins", value: summary.failedLogins, color: "#DC2626" },
                { label: "Locked", value: summary.lockedAccounts, color: "#D97706" },
                { label: "Suspicious IPs", value: summary.suspiciousIps, color: "#7C3AED" },
                { label: "Total Events", value: summary.total, color: "#2563EB" },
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
              {log.user && <Text style={styles.logUser}>👤 {log.user.name} (@{log.user.username})</Text>}
              <Text style={styles.logIp}>🌐 {log.ipAddress}</Text>
              {log.details && <Text style={styles.logDetails}>{log.details}</Text>}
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
  filterChipActive: { backgroundColor: "#EA580C", borderColor: "#EA580C" },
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
