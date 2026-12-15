import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Button, Chip } from "react-native-paper";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

interface DashboardData {
  stats?: {
    pendingLeaves?: number;
    myTasks?: number;
    openKaizen?: number;
    unreadNotices?: number;
  };
}

export default function HomeScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const [data, setData] = useState<DashboardData>({});
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try {
      const d = await api<DashboardData>("/dashboard");
      setData(d);
    } catch { /* ignore */ }
  }

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  useEffect(() => { load(); }, []);

  const stats = [
    { label: "Pending Leaves", value: data.stats?.pendingLeaves ?? 0, screen: "Leaves" },
    { label: "My Tasks", value: data.stats?.myTasks ?? 0, screen: "Tasks" },
    { label: "Open Kaizen", value: data.stats?.openKaizen ?? 0, screen: "Kaizen" },
    { label: "Notices", value: data.stats?.unreadNotices ?? 0, screen: "Notices" },
  ];

  const quickActions = [
    { label: "Apply Leave", screen: "ApplyLeave", icon: "calendar" },
    { label: "My Tasks", screen: "Tasks", icon: "checkbox-marked" },
    { label: "Notices", screen: "Notices", icon: "bell" },
    { label: "Kaizen", screen: "Kaizen", icon: "lightbulb" },
    { label: "Checklist", screen: "Checklist", icon: "format-list-checks" },
    { label: "Chat", screen: "Chat", icon: "chat" },
  ];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <View>
          <Text variant="titleMedium" style={{ fontWeight: "bold" }}>
            Hello, {user?.name?.split(" ")[0] ?? "there"} 👋
          </Text>
          <Text variant="bodySmall" style={{ color: "#888", textTransform: "capitalize" }}>
            {user?.role}
          </Text>
        </View>
        <Button mode="text" onPress={signOut} compact>Logout</Button>
      </View>

      <View style={styles.statsRow}>
        {stats.map((s) => (
          <Card key={s.label} style={styles.statCard} onPress={() => navigation.navigate(s.screen)}>
            <Card.Content style={{ alignItems: "center" }}>
              <Text variant="headlineMedium" style={{ fontWeight: "bold" }}>{s.value}</Text>
              <Text variant="labelSmall" style={{ color: "#666", textAlign: "center", marginTop: 2 }}>{s.label}</Text>
            </Card.Content>
          </Card>
        ))}
      </View>

      <Text variant="titleSmall" style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {quickActions.map((a) => (
          <Card key={a.label} style={styles.actionCard} onPress={() => navigation.navigate(a.screen)}>
            <Card.Content style={{ alignItems: "center" }}>
              <Text variant="bodyMedium" style={{ fontWeight: "600" }}>{a.label}</Text>
            </Card.Content>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, paddingTop: 24, backgroundColor: "#fff" },
  statsRow: { flexDirection: "row", flexWrap: "wrap", padding: 8, gap: 8, justifyContent: "space-between" },
  statCard: { width: "47%", marginVertical: 4 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, color: "#555", fontWeight: "600" },
  actionsGrid: { flexDirection: "row", flexWrap: "wrap", padding: 8, gap: 8 },
  actionCard: { width: "47%", marginVertical: 4 },
});
