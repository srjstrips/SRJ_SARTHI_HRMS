import { useEffect, useState } from "react";
import { FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, FAB, Button } from "react-native-paper";
import { api } from "../../api/client";

interface Leave {
  id: number;
  type: string;
  startDate: string;
  endDate: string;
  status: string;
  reason: string;
  totalDays: number;
}

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  approved: "#10b981",
  rejected: "#ef4444",
  cancelled: "#9ca3af",
};

export default function LeavesScreen({ navigation }: any) {
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try {
      const data = await api<{ items: Leave[] }>("/leave");
      setLeaves(data.items ?? []);
    } catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#f5f5f5" }}>
      <FlatList
        data={leaves}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={{ textAlign: "center", marginTop: 40, color: "#888" }}>No leave applications</Text>
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <Card.Content>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text variant="titleSmall" style={{ fontWeight: "600", textTransform: "capitalize" }}>
                  {item.type.replace("_", " ")}
                </Text>
                <Chip compact textStyle={{ fontSize: 11 }}
                  style={{ backgroundColor: `${STATUS_COLORS[item.status]}22` }}>
                  <Text style={{ color: STATUS_COLORS[item.status], fontSize: 11 }}>{item.status}</Text>
                </Chip>
              </View>
              <Text variant="bodySmall" style={{ color: "#555", marginTop: 4 }}>
                {new Date(item.startDate).toLocaleDateString()} — {new Date(item.endDate).toLocaleDateString()} · {item.totalDays} day(s)
              </Text>
              <Text variant="bodySmall" style={{ color: "#888", marginTop: 2 }} numberOfLines={2}>{item.reason}</Text>
            </Card.Content>
          </Card>
        )}
      />
      <FAB icon="plus" style={styles.fab} onPress={() => navigation.navigate("ApplyLeave")} label="Apply" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12 },
  card: { marginBottom: 10 },
  fab: { position: "absolute", right: 16, bottom: 24 },
});
