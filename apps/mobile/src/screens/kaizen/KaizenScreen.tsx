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
  submitted: "#92400E",
  hod_approved: "#1E40AF",
  hod_rejected: "#B91C1C",
  director_approved: "#15803D",
  director_rejected: "#B91C1C",
};
const STATUS_LABELS: Record<string, string> = {
  submitted: "HOD is checking",
  hod_approved: "HOD approved",
  hod_rejected: "HOD said no",
  director_approved: "Approved",
  director_rejected: "Not approved",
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
    <View style={{ flex: 1, backgroundColor: "#FBF8F3" }}>
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={[styles.empty, err ? { color: "#B91C1C" } : null]}>{err ?? "No kaizen submissions"}</Text>}
        renderItem={({ item }) => (
          <Card style={styles.card} onPress={() => navigation.navigate("KaizenDetail", { id: item.id })}>
            <Card.Content>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 17, color: "#57534E" }}>{item.teamVisibility}</Text>
                <Chip textStyle={{ fontSize: 17, fontWeight: "700", color: STATUS_COLORS[item.status] ?? "#666" }}
                  style={{ backgroundColor: `${STATUS_COLORS[item.status] ?? "#666"}22` }}>
                  {STATUS_LABELS[item.status] ?? item.status}
                </Chip>
              </View>
              <Text style={{ fontSize: 19, fontWeight: "700", marginTop: 6, color: "#1C1917" }}>{item.ideaTitle}</Text>
              <Text style={{ fontSize: 17, color: "#44403C", marginTop: 4 }} numberOfLines={2}>{item.descriptionOfIdea}</Text>
              <Text style={{ fontSize: 17, color: "#57534E", marginTop: 6 }}>
                {item.owner?.name} · {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </Card.Content>
          </Card>
        )}
      />
      <FAB icon="plus" style={styles.fab} label="Share an idea" onPress={() => navigation.navigate("KaizenSubmit")} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12 },
  card: { marginBottom: 12, borderRadius: 16 },
  empty: { textAlign: "center", marginTop: 40, color: "#57534E", fontSize: 17 },
  fab: { position: "absolute", right: 16, bottom: 24 },
});
