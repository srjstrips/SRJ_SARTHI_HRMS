import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, Divider } from "react-native-paper";
import Button from "../components/Button";
import { api } from "../api/client";

interface AttRecord {
  id: number; date: string; checkIn: string | null; checkOut: string | null; status: string;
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

const STATUS_COLORS: Record<string, string> = {
  present: "#15803D", absent: "#B91C1C", half_day: "#f59e0b", wfh: "#3b82f6", holiday: "#8b5cf6",
};

export default function AttendanceScreen() {
  const [todayRec, setTodayRec] = useState<AttRecord | null>(null);
  const [history, setHistory] = useState<AttRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function loadToday() {
    try { const r = await api<AttRecord | null>("/attendance/today"); setTodayRec(r); }
    catch { setTodayRec(null); }
  }
  async function loadHistory() {
    const d = new Date();
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    try { const r = await api<AttRecord[]>(`/attendance/my?month=${month}`); setHistory(r ?? []); }
    catch { setHistory([]); }
  }
  async function refresh() {
    setRefreshing(true); await Promise.all([loadToday(), loadHistory()]); setRefreshing(false);
  }
  useEffect(() => { loadToday(); loadHistory(); }, []);

  async function checkIn() {
    setBusy(true);
    try { await api("/attendance/check-in", { method: "POST", body: JSON.stringify({}) }); await loadToday(); }
    catch (e) { alert((e as Error).message); } finally { setBusy(false); }
  }
  async function checkOut() {
    setBusy(true);
    try { await api("/attendance/check-out", { method: "POST", body: JSON.stringify({}) }); await loadToday(); }
    catch (e) { alert((e as Error).message); } finally { setBusy(false); }
  }

  const checkedIn = !!todayRec?.checkIn;
  const checkedOut = !!todayRec?.checkOut;
  const present = history.filter((r) => r.status === "present").length;
  const wfh = history.filter((r) => r.status === "wfh").length;

  return (
    <ScrollView style={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      {/* Today card */}
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleSmall" style={{ fontWeight: "700", marginBottom: 12 }}>
            Today — {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "space-around", marginBottom: 16 }}>
            <View style={{ alignItems: "center" }}>
              <Text variant="labelSmall" style={{ color: "#888" }}>Check In</Text>
              <Text variant="titleMedium" style={{ fontWeight: "700", color: "#1d4ed8" }}>{fmt(todayRec?.checkIn ?? null)}</Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text variant="labelSmall" style={{ color: "#888" }}>Check Out</Text>
              <Text variant="titleMedium" style={{ fontWeight: "700", color: "#7c3aed" }}>{fmt(todayRec?.checkOut ?? null)}</Text>
            </View>
            {todayRec?.checkIn && todayRec?.checkOut && (
              <View style={{ alignItems: "center" }}>
                <Text variant="labelSmall" style={{ color: "#888" }}>Duration</Text>
                <Text variant="titleMedium" style={{ fontWeight: "700", color: "#059669" }}>{dur(todayRec.checkIn, todayRec.checkOut)}</Text>
              </View>
            )}
          </View>
          {!checkedIn && (
            <Button mode="contained" onPress={checkIn} loading={busy} disabled={busy}
              style={{ backgroundColor: "#15803D" }} icon="login">Check In</Button>
          )}
          {checkedIn && !checkedOut && (
            <Button mode="contained" onPress={checkOut} loading={busy} disabled={busy}
              style={{ backgroundColor: "#B91C1C" }} icon="logout">Check Out</Button>
          )}
          {checkedIn && checkedOut && (
            <Button mode="outlined" disabled icon="check-circle">Done for today ✓</Button>
          )}
        </Card.Content>
      </Card>

      {/* Stats */}
      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <Card.Content style={{ alignItems: "center" }}>
            <Text variant="headlineSmall" style={{ fontWeight: "700", color: "#15803D" }}>{present}</Text>
            <Text variant="labelSmall" style={{ color: "#666" }}>Present</Text>
          </Card.Content>
        </Card>
        <Card style={styles.statCard}>
          <Card.Content style={{ alignItems: "center" }}>
            <Text variant="headlineSmall" style={{ fontWeight: "700", color: "#3b82f6" }}>{wfh}</Text>
            <Text variant="labelSmall" style={{ color: "#666" }}>WFH</Text>
          </Card.Content>
        </Card>
        <Card style={styles.statCard}>
          <Card.Content style={{ alignItems: "center" }}>
            <Text variant="headlineSmall" style={{ fontWeight: "700", color: "#6b7280" }}>{history.length}</Text>
            <Text variant="labelSmall" style={{ color: "#666" }}>Total</Text>
          </Card.Content>
        </Card>
      </View>

      {/* History */}
      <Text variant="titleSmall" style={styles.sectionTitle}>This Month</Text>
      {history.slice(0, 20).map((r) => (
        <Card key={r.id} style={[styles.card, { marginTop: 4 }]}>
          <Card.Content style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text variant="bodyMedium" style={{ fontWeight: "700" }}>
                {new Date(r.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
              </Text>
              <Text variant="bodySmall" style={{ color: "#666", marginTop: 2 }}>
                {fmt(r.checkIn)} → {fmt(r.checkOut)}
                {r.checkIn && r.checkOut ? `  (${dur(r.checkIn, r.checkOut)})` : ""}
              </Text>
            </View>
            <Chip compact textStyle={{ fontSize: 15, color: STATUS_COLORS[r.status] ?? "#666" }}
              style={{ backgroundColor: `${STATUS_COLORS[r.status] ?? "#666"}22` }}>
              {r.status.replace("_", " ")}
            </Chip>
          </Card.Content>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  card: { margin: 12, marginBottom: 0 },
  statsRow: { flexDirection: "row", padding: 12, gap: 8 },
  statCard: { flex: 1 },
  sectionTitle: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4, fontWeight: "700", color: "#555" },
});
