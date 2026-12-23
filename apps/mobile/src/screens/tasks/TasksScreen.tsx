import { useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, FAB, Searchbar } from "react-native-paper";
import Button from "../../components/Button";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../api/client";

interface Task {
  id: number; title: string; status: string; priority: string;
  type: string; dueDate: string | null;
  assignee?: { name: string };
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "#6b7280", medium: "#f59e0b", high: "#f97316", urgent: "#B91C1C",
};

type Scope = "mine" | "assigned_by_me" | "team";
const SCOPES: { v: Scope; label: string }[] = [
  { v: "mine", label: "My tasks" }, { v: "assigned_by_me", label: "Assigned by me" }, { v: "team", label: "Team" },
];

export default function TasksScreen({ navigation }: any) {
  const { user } = useAuth();
  const [scope, setScope] = useState<Scope>("mine");
  const scopeRef = useRef<Scope>("mine");
  scopeRef.current = scope;
  const [stats, setStats] = useState<{ myOpen: number; overdue: number; doneThisWeek: number } | null>(null);
  const [hodScope, setHodScope] = useState<"own_department" | "any_department" | null>(null);
  const [settingErr, setSettingErr] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [canAssign, setCanAssign] = useState(false);

  async function load() {
    try {
      const [data, st] = await Promise.all([api<Task[]>(`/tasks?scope=${scopeRef.current}`), api<typeof stats>("/tasks/stats").catch(() => null)]);
      setTasks(data ?? []);
      setStats(st);
    } catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  async function changeScope(next: "own_department" | "any_department") {
    setSettingErr(null);
    try {
      const r = await api<{ hodAssignScope: "own_department" | "any_department" }>("/tasks/settings", { method: "PATCH", body: JSON.stringify({ hodAssignScope: next }) });
      setHodScope(r.hodAssignScope);
    } catch (e) { setSettingErr((e as Error).message); }
  }

  useEffect(() => {
    load();
  }, [scope]);

  useEffect(() => {
    if (user?.role === "super_admin") api<{ hodAssignScope: "own_department" | "any_department" }>("/tasks/settings").then((r) => setHodScope(r.hodAssignScope)).catch(() => {});
    api<unknown[]>("/tasks/assignees").then((a) => setCanAssign((a ?? []).length > 0)).catch(() => {});
    return navigation.addListener("focus", () => load());
  }, []);

  const filtered = search
    ? tasks.filter((t) => t.title.toLowerCase().includes(search.toLowerCase()))
    : tasks;

  return (
    <View style={{ flex: 1, backgroundColor: "#FBF8F3" }}>
      {stats && (
        <View style={styles.stats}>
          {[["Open", stats.myOpen, "#2563eb"], ["Overdue", stats.overdue, "#B91C1C"], ["Done (7d)", stats.doneThisWeek, "#15803D"]].map(([l, v, c]) => (
            <View key={String(l)} style={styles.stat}><Text style={{ fontSize: 22, fontWeight: "700", color: String(c) }}>{String(v)}</Text><Text style={{ fontSize: 15, color: "#6b7280" }}>{String(l)}</Text></View>
          ))}
        </View>
      )}
      <View style={styles.scopes}>
        {SCOPES.map((s) => (
          <Chip key={s.v} selected={scope === s.v} onPress={() => setScope(s.v)} style={{ marginRight: 8 }}>{s.label}</Chip>
        ))}
      </View>
      {hodScope && (
        <View style={styles.setting}>
          <Text style={{ fontWeight: "700", fontSize: 16 }}>HODs can assign tasks to</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <Button compact mode={hodScope === "own_department" ? "contained" : "outlined"} onPress={() => changeScope("own_department")}>Own dept</Button>
            <Button compact mode={hodScope === "any_department" ? "contained" : "outlined"} onPress={() => changeScope("any_department")}>Any dept</Button>
          </View>
          {settingErr ? <Text style={{ color: "#B91C1C", fontSize: 15, marginTop: 4 }}>{settingErr}</Text> : null}
        </View>
      )}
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
                <Text variant="titleSmall" style={{ flex: 1, fontWeight: "700", marginRight: 8 }}>{item.title}</Text>
                <Chip compact textStyle={{ fontSize: 15, color: PRIORITY_COLORS[item.priority] ?? "#666" }}
                  style={{ backgroundColor: `${PRIORITY_COLORS[item.priority] ?? "#666"}22` }}>
                  {item.priority}
                </Chip>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <Chip compact textStyle={{ fontSize: 15 }} style={{ backgroundColor: "#e5e7eb" }}>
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
  stats: { flexDirection: "row", justifyContent: "space-around", backgroundColor: "#fff", margin: 12, marginBottom: 0, padding: 12, borderRadius: 12 },
  stat: { alignItems: "center" },
  scopes: { flexDirection: "row", paddingHorizontal: 12, paddingTop: 12 },
  setting: { backgroundColor: "#fff", marginHorizontal: 12, marginTop: 12, padding: 12, borderRadius: 12 },
  list: { paddingHorizontal: 12, paddingBottom: 16 },
  card: { marginBottom: 8 },
  fab: { position: "absolute", right: 16, bottom: 24 },
});
