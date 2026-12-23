import { useEffect, useState } from "react";
import { FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, FAB } from "react-native-paper";
import { api } from "../../api/client";

interface Kaizen {
  id: number; ideaTitle: string; descriptionOfIdea: string;
  teamVisibility: string; status: string; createdAt: string;
  owner: { id: number; name: string };
}

const STATUS_COLORS: Record<string, string> = {
  submitted: "#f59e0b",
  hod_approved: "#3b82f6",
  hod_rejected: "#ef4444",
  director_approved: "#10b981",
  director_rejected: "#ef4444",
};
const STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  hod_approved: "HOD Approved",
  hod_rejected: "HOD Rejected",
  director_approved: "Approved",
  director_rejected: "Rejected",
};

export default function KaizenScreen({ navigation }: any) {
  const [items, setItems] = useState<Kaizen[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try { setItems((await api<Kaizen[]>("/kaizen")) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => {
    load();
    return navigation.addListener("focus", load);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#FAF7F2" }}>
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={[styles.empty, err ? { color: "#DC2626" } : null]}>{err ?? "No kaizen submissions"}</Text>}
        renderItem={({ item }) => (
          <Card style={styles.card} onPress={() => navigation.navigate("KaizenDetail", { id: item.id })}>
            <Card.Content>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text variant="labelSmall" style={{ color: "#888" }}>{item.teamVisibility}</Text>
                <Chip compact textStyle={{ fontSize: 12, color: STATUS_COLORS[item.status] ?? "#666" }}
                  style={{ backgroundColor: `${STATUS_COLORS[item.status] ?? "#666"}22` }}>
                  {STATUS_LABELS[item.status] ?? item.status}
                </Chip>
              </View>
              <Text variant="titleSmall" style={{ fontWeight: "600", marginTop: 4 }}>{item.ideaTitle}</Text>
              <Text variant="bodySmall" style={{ color: "#555", marginTop: 2 }} numberOfLines={2}>{item.descriptionOfIdea}</Text>
              <Text variant="bodySmall" style={{ color: "#888", marginTop: 4 }}>
                {item.owner?.name} · {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </Card.Content>
          </Card>
        )}
      />
      <FAB icon="plus" style={styles.fab} label="Submit" onPress={() => navigation.navigate("KaizenSubmit")} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12 },
  card: { marginBottom: 8 },
  empty: { textAlign: "center", marginTop: 40, color: "#888" },
  fab: { position: "absolute", right: 16, bottom: 24 },
});
