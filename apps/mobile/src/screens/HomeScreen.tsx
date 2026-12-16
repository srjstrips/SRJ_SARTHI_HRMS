import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip } from "react-native-paper";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

interface DashData {
  tasks?: { pending?: number; in_progress?: number; completed?: number };
  pendingLeaves?: number;
  openLeaves?: number;
  kaizenThisMonth?: number;
  kaizenCount?: number;
  pendingSignups?: number;
  teamSize?: number;
  birthdays?: { name: string; dob: string; daysLeft: number }[];
}

export default function HomeScreen({ navigation }: any) {
  const { user } = useAuth();
  const [data, setData] = useState<DashData>({});
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { const d = await api<DashData>("/dashboard"); setData(d); }
    catch { /* ignore */ }
  }
  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  const role = user?.role ?? "";
  const isAdmin = ["super_admin", "hr", "director"].includes(role);
  const isHod = role === "hod" || role === "sub_hod";

  const stats = [
    { label: "My Tasks", value: (data.tasks?.pending ?? 0) + (data.tasks?.in_progress ?? 0), screen: "Tasks" },
    { label: "Leaves", value: isAdmin ? (data.openLeaves ?? 0) : (data.pendingLeaves ?? 0), screen: "Leaves" },
    ...(isHod ? [{ label: "Team Size", value: data.teamSize ?? 0, screen: "Employees" }] : []),
    ...(isAdmin ? [{ label: "Pending Signups", value: data.pendingSignups ?? 0, screen: "PendingSignups" }] : []),
  ];

  const quickActions = [
    { label: "Attendance", screen: "Attendance", emoji: "⏰" },
    { label: "My Tasks", screen: "Tasks", emoji: "✅" },
    { label: "Apply Leave", screen: "ApplyLeave", emoji: "📅" },
    { label: "Notices", screen: "Notices", emoji: "📢" },
    { label: "Kaizen", screen: "Kaizen", emoji: "💡" },
    { label: "Checklist", screen: "Checklist", emoji: "📋" },
  ];

  return (
    <ScrollView style={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text variant="titleLarge" style={{ fontWeight: "bold", color: "#fff" }}>
            Hello, {user?.name?.split(" ")[0] ?? "there"} 👋
          </Text>
          <Text variant="bodySmall" style={{ color: "#bfdbfe", textTransform: "capitalize", marginTop: 2 }}>
            {role.replace("_", " ")} · {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}
          </Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        {stats.map((s) => (
          <Card key={s.label} style={styles.statCard} onPress={() => navigation.navigate(s.screen)}>
            <Card.Content style={{ alignItems: "center", paddingVertical: 16 }}>
              <Text variant="headlineMedium" style={{ fontWeight: "bold", color: "#1d4ed8" }}>{s.value}</Text>
              <Text variant="labelSmall" style={{ color: "#666", textAlign: "center", marginTop: 4 }}>{s.label}</Text>
            </Card.Content>
          </Card>
        ))}
      </View>

      {/* Birthday notifications */}
      {(data.birthdays ?? []).length > 0 && (
        <Card style={styles.card}>
          <Card.Title title="🎂 Upcoming Birthdays" titleVariant="titleSmall" />
          <Card.Content style={{ gap: 8 }}>
            {(data.birthdays ?? []).map((b, i) => (
              <View key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text variant="bodyMedium">{b.name}</Text>
                <Chip compact textStyle={{ fontSize: 11 }}
                  style={{ backgroundColor: b.daysLeft === 0 ? "#fef3c7" : "#f3f4f6" }}>
                  {b.daysLeft === 0 ? "🎁 Today!" : `in ${b.daysLeft}d`}
                </Chip>
              </View>
            ))}
          </Card.Content>
        </Card>
      )}

      {/* Quick Actions */}
      <Text variant="titleSmall" style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {quickActions.map((a) => (
          <Card key={a.label} style={styles.actionCard} onPress={() => { try { navigation.navigate(a.screen); } catch {} }}>
            <Card.Content style={{ alignItems: "center", paddingVertical: 16 }}>
              <Text style={{ fontSize: 28 }}>{a.emoji}</Text>
              <Text variant="bodySmall" style={{ fontWeight: "600", marginTop: 6, textAlign: "center" }}>{a.label}</Text>
            </Card.Content>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: { backgroundColor: "#1d4ed8", padding: 20, paddingTop: 24, paddingBottom: 28 },
  statsRow: { flexDirection: "row", flexWrap: "wrap", padding: 12, gap: 8, marginTop: -16 },
  statCard: { width: "47%", elevation: 3 },
  sectionTitle: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4, color: "#555", fontWeight: "600" },
  actionsGrid: { flexDirection: "row", flexWrap: "wrap", padding: 12, gap: 8, paddingBottom: 24 },
  actionCard: { width: "30%", flex: 1 },
  card: { margin: 12, marginTop: 8 },
});
