import { useEffect, useState } from "react";
import { FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, FAB, Searchbar } from "react-native-paper";
import { api } from "../../api/client";

interface Task {
  id: number; title: string; status: string; priority: string;
  type: string; dueDate: string | null;
  assignee?: { name: string };
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "#6b7280", medium: "#f59e0b", high: "#f97316", urgent: "#ef4444",
};

export default function TasksScreen({ navigation }: any) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [canAssign, setCanAssign] = useState(false);

  async function load() {
    try {
      const data = await api<Task[]>("/tasks");
      setTasks(data ?? []);
    } catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => {
    load();
    api<unknown[]>("/tasks/assignees").then((a) => setCanAssign((a ?? []).length > 0)).catch(() => {});
    return navigation.addListener("focus", load);
  }, []);

  const filtered = search
    ? tasks.filter((t) => t.title.toLowerCase().includes(search.toLowerCase()))
    : tasks;

  return (
    <View style={{ flex: 1, backgroundColor: "#FAF7F2" }}>
      <Searchbar placeholder="Search tasks…" value={search} onChangeText={setSearch} style={styles.search} />
      <FlatList
        data={filtered}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={{ textAlign: "center", marginTop: 40, color: "#888" }}>No tasks</Text>
        }
        renderItem={({ item }) => (
          <Card style={styles.card} onPress={() => navigation.navigate("TaskDetail", { id: item.id })}>
            <Card.Content>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                <Text variant="titleSmall" style={{ flex: 1, fontWeight: "600", marginRight: 8 }}>{item.title}</Text>
                <Chip compact textStyle={{ fontSize: 11, color: PRIORITY_COLORS[item.priority] ?? "#666" }}
                  style={{ backgroundColor: `${PRIORITY_COLORS[item.priority] ?? "#666"}22` }}>
                  {item.priority}
                </Chip>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <Chip compact textStyle={{ fontSize: 10 }} style={{ backgroundColor: "#e5e7eb" }}>
                  {item.status.replace("_", " ")}
                </Chip>
                {item.dueDate && (
                  <Text variant="bodySmall" style={{ color: "#888", alignSelf: "center" }}>
                    Due {new Date(item.dueDate).toLocaleDateString()}
                  </Text>
                )}
              </View>
            </Card.Content>
          </Card>
        )}
      />
      {canAssign && (
        <FAB icon="plus" style={styles.fab} label="New task" onPress={() => navigation.navigate("NewTask")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { margin: 12, borderRadius: 8 },
  list: { paddingHorizontal: 12, paddingBottom: 16 },
  card: { marginBottom: 8 },
  fab: { position: "absolute", right: 16, bottom: 24 },
});
