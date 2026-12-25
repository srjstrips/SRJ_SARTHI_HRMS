import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text, Card, Chip, FAB, TextInput } from "react-native-paper";
import Button from "../../components/Button";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";

interface Leave {
  id: number;
  type: string;
  startDate: string;
  endDate: string;
  status: string;
  reason: string;
  days: string | number;
  user?: { id: number; name: string };
  /** From /leave/pending: which step this person may take. */
  canLevel1?: boolean;
  canLevel2?: boolean;
}
interface Balance { casual: string; sick: string; earned: string; year: number }

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  hod_approved: "#3b82f6",
  approved: "#15803D",
  rejected: "#B91C1C",
  cancelled: "#9ca3af",
};

function LeaveCard({ item, showUser, actions }: { item: Leave; showUser?: boolean; actions?: React.ReactNode }) {
  const color = STATUS_COLORS[item.status] ?? "#666";
  return (
    <Card style={styles.card}>
      <Card.Content>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="titleSmall" style={{ fontWeight: "700", textTransform: "capitalize" }}>
            {showUser && item.user ? `${item.user.name} · ` : ""}{item.type.replace("_", " ")}
          </Text>
          <Chip compact textStyle={{ fontSize: 15, color }} style={{ backgroundColor: `${color}22` }}>
            {item.status.replace("_", " ")}
          </Chip>
        </View>
        <Text variant="bodySmall" style={{ color: "#555", marginTop: 4 }}>
          {new Date(item.startDate).toLocaleDateString()} — {new Date(item.endDate).toLocaleDateString()} · {Number(item.days)} day(s)
        </Text>
        <Text variant="bodySmall" style={{ color: "#888", marginTop: 2 }} numberOfLines={3}>{item.reason}</Text>
      </Card.Content>
      {actions ? <Card.Actions>{actions}</Card.Actions> : null}
    </Card>
  );
}

export default function LeavesScreen({ navigation }: any) {
  const { user } = useAuth();
  const role = user?.role as string | undefined;
  const roleHod = role === "hod" || role === "super_admin";
  const roleHr = role === "hr" || role === "director" || role === "super_admin";

  const [balance, setBalance] = useState<Balance | null>(null);
  const [mine, setMine] = useState<Leave[]>([]);
  const [hodQueue, setHodQueue] = useState<Leave[]>([]);
  const [hrQueue, setHrQueue] = useState<Leave[]>([]);
  const [remark, setRemark] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try {
      const [b, m] = await Promise.all([api<Balance>("/leave/balance"), api<Leave[]>("/leave/me")]);
      setBalance(b); setMine(m ?? []); setErr(null);
    } catch (e) { setErr((e as Error).message); }
    // Anyone can be a leave approver (Super admin sets them), so always ask; the list holds only what this person may approve.
    try {
      const q = (await api<Leave[]>("/leave/pending")) ?? [];
      setHodQueue(q.filter((l) => l.status === "pending" && l.canLevel1));
      setHrQueue(q.filter((l) => l.status === "hod_approved" && l.canLevel2));
    } catch { /* queue is optional */ }
  }

  // Leave approvers set by Super admin can have any role, so also show a queue that has items.
  const isHodQueue = roleHod || hodQueue.length > 0;
  const isHrQueue = roleHr || hrQueue.length > 0;

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, [role]);

  async function decide(id: number, who: "hod" | "hr", decision: "approve" | "reject") {
    try {
      await api(`/leave/${id}/${who}-decide`, {
        method: "POST",
        body: JSON.stringify({ decision, remark: remark.trim() || undefined }),
      });
      setRemark("");
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  async function cancel(id: number) {
    try { await api(`/leave/${id}/cancel`, { method: "POST" }); await load(); }
    catch (e) { setErr((e as Error).message); }
  }

  const queueActions = (id: number, who: "hod" | "hr") => (
    <>
      <Button compact onPress={() => decide(id, who, "approve")}>Approve</Button>
      <Button compact textColor="#B91C1C" onPress={() => decide(id, who, "reject")}>Reject</Button>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#FBF8F3" }}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
      >
        {err ? <Text style={styles.err}>{err}</Text> : null}

        {balance && (
          <View style={styles.balRow}>
            {(["casual", "sick", "earned"] as const).map((k) => (
              <Card key={k} style={styles.balCard}>
                <Card.Content style={{ alignItems: "center" }}>
                  <Text variant="headlineSmall" style={{ fontWeight: "700" }}>{Number(balance[k])}</Text>
                  <Text variant="labelSmall" style={{ color: "#888", textTransform: "capitalize" }}>{k}</Text>
                </Card.Content>
              </Card>
            ))}
          </View>
        )}

        <Text variant="titleSmall" style={styles.section}>My applications</Text>
        {mine.length === 0 && (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIcon}><Ionicons name="calendar-outline" size={30} color="#C2410C" /></View>
            <Text style={styles.emptyTitle}>No leave applications yet</Text>
            <Text style={styles.emptyText}>When you apply for leave, you can follow its approval here.</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate("ApplyLeave")} accessibilityRole="button">
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.emptyBtnText}>Apply for leave</Text>
            </TouchableOpacity>
          </View>
        )}
        {mine.map((l) => (
          <LeaveCard
            key={l.id}
            item={l}
            actions={
              ["pending", "hod_approved"].includes(l.status)
                ? <Button compact onPress={() => cancel(l.id)}>Cancel request</Button>
                : undefined
            }
          />
        ))}

        {(isHodQueue || isHrQueue) && (
          <TextInput
            dense mode="outlined" value={remark} onChangeText={setRemark}
            label="Remark (optional, saved with your decision)"
            style={{ marginTop: 20 }}
          />
        )}

        {isHodQueue && (
          <>
            <Text variant="titleSmall" style={styles.section}>Pending — first approval</Text>
            {hodQueue.length === 0 && <Text style={styles.empty}>Nothing to review</Text>}
            {hodQueue.map((l) => <LeaveCard key={l.id} item={l} showUser actions={queueActions(l.id, "hod")} />)}
          </>
        )}

        {isHrQueue && (
          <>
            <Text variant="titleSmall" style={styles.section}>Pending — final approval</Text>
            {hrQueue.length === 0 && <Text style={styles.empty}>Nothing to review</Text>}
            {hrQueue.map((l) => <LeaveCard key={l.id} item={l} showUser actions={queueActions(l.id, "hr")} />)}
          </>
        )}
      </ScrollView>
      <FAB icon="plus" style={styles.fab} onPress={() => navigation.navigate("ApplyLeave")} label="Apply" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, paddingBottom: 90 },
  card: { marginBottom: 10 },
  section: { marginTop: 16, marginBottom: 8, fontWeight: "700", color: "#555" },
  empty: { textAlign: "center", marginVertical: 16, color: "#888" },
  emptyBox: { alignItems: "center", backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: "#E7E1D8", paddingVertical: 28, paddingHorizontal: 20 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#FFF1E6", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: "#1C1917" },
  emptyText: { fontSize: 15, color: "#57534E", textAlign: "center", marginTop: 6, lineHeight: 21 },
  emptyBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16, height: 46, paddingHorizontal: 20, borderRadius: 12, backgroundColor: "#C2410C" },
  emptyBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  err: { color: "#B91C1C", textAlign: "center", marginBottom: 8 },
  balRow: { flexDirection: "row", gap: 8 },
  balCard: { flex: 1 },
  fab: { position: "absolute", right: 16, bottom: 24 },
});
