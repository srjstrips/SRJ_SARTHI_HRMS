import { useEffect, useState } from "react";
import { FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, FAB } from "react-native-paper";
import { api } from "../../api/client";

interface Kaizen {
  id: number; refId: string; title: string; status: string;
  category: string; createdAt: string;
  submittedBy: { name: string };
}

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b", approved: "#10b981", rejected: "#ef4444", implemented: "#3b82f6",
};

export default function KaizenScreen({ navigation }: any) {
  const [items, setItems] = useState<Kaizen[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { const d = await api<{ items: Kaizen[] }>("/kaizen"); setItems(d.items ?? []); }
    catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#f5f5f5" }}>
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>No kaizen submissions</Text>}
        renderItem={({ item }) => (
          <Card style={styles.card} onPress={() => navigation.navigate("KaizenDetail", { id: item.id })}>
            <Card.Content>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text variant="labelSmall" style={{ color: "#888" }}>{item.refId}</Text>
                <Chip compact textStyle={{ fontSize: 11, color: STATUS_COLORS[item.status] ?? "#666" }}
                  style={{ backgroundColor: `${STATUS_COLORS[item.status] ?? "#666"}22` }}>
                  {item.status}
                </Chip>
              </View>
              <Text variant="titleSmall" style={{ fontWeight: "600", marginTop: 4 }}>{item.title}</Text>
              <Text variant="bodySmall" style={{ color: "#888", marginTop: 2 }}>
                {item.category} · {item.submittedBy?.name} · {new Date(item.createdAt).toLocaleDateString()}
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
