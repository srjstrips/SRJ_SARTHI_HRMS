import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, Button, Checkbox, TextInput } from "react-native-paper";
import { api } from "../../api/client";

interface Task {
  id: number; title: string; description: string; status: string;
  priority: string; type: string; dueDate: string | null;
  assignee?: { name: string }; creator?: { name: string };
  subtasks: { id: number; title: string; completed: boolean }[];
}

export default function TaskDetailScreen({ route, navigation }: any) {
  const { id } = route.params;
  const [task, setTask] = useState<Task | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [newSub, setNewSub] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  async function load() {
    try { setTask(await api<Task>(`/tasks/${id}`)); } catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, [id]);

  async function toggleSub(subId: number, completed: boolean) {
    try {
      await api(`/tasks/${id}/subtasks/${subId}`, { method: "PATCH", body: JSON.stringify({ completed: !completed }) });
      setTask((t) => t ? { ...t, subtasks: t.subtasks.map((s) => s.id === subId ? { ...s, completed: !completed } : s) } : t);
    } catch { /* ignore */ }
  }

  async function addSubtask() {
    if (!newSub.trim()) return;
    setAddBusy(true);
    try {
      await api(`/tasks/${id}/subtasks`, { method: "POST", body: JSON.stringify({ title: newSub }) });
      setNewSub("");
      await load();
    } catch { /* ignore */ } finally { setAddBusy(false); }
  }

  async function updateStatus(status: string) {
    try {
      await api(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setTask((t) => t ? { ...t, status } : t);
    } catch { /* ignore */ }
  }

  if (!task) return <Text style={{ textAlign: "center", marginTop: 40 }}>Loading…</Text>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#FAF7F2" }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={{ fontWeight: "bold" }}>{task.title}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Chip compact>{task.status.replace("_", " ")}</Chip>
            <Chip compact>{task.priority}</Chip>
            <Chip compact style={{ backgroundColor: "#e5e7eb" }}>{task.type.replace("_", " ")}</Chip>
          </View>
          {task.description ? (
            <Text variant="bodyMedium" style={{ marginTop: 12, color: "#555" }}>{task.description}</Text>
          ) : null}
          <View style={{ marginTop: 12, gap: 4 }}>
            {task.assignee && <Text variant="bodySmall" style={{ color: "#888" }}>Assignee: {task.assignee.name}</Text>}
            {task.dueDate && <Text variant="bodySmall" style={{ color: "#888" }}>Due: {new Date(task.dueDate).toLocaleDateString()}</Text>}
          </View>
        </Card.Content>
        <Card.Actions>
          {task.status !== "done" && (
            <Button compact onPress={() => updateStatus("done")}>Mark Done</Button>
          )}
          {task.status === "todo" && (
            <Button compact onPress={() => updateStatus("in_progress")}>Start</Button>
          )}
        </Card.Actions>
      </Card>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Subtasks ({task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length})
      </Text>
      <Card style={styles.card}>
        <Card.Content>
          {task.subtasks.map((s) => (
            <View key={s.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 4 }}>
              <Checkbox status={s.completed ? "checked" : "unchecked"} onPress={() => toggleSub(s.id, s.completed)} />
              <Text variant="bodyMedium" style={{ flex: 1, textDecorationLine: s.completed ? "line-through" : "none", color: s.completed ? "#aaa" : "#333" }}>
                {s.title}
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <TextInput value={newSub} onChangeText={setNewSub} placeholder="Add subtask…"
              style={{ flex: 1, height: 40 }} dense />
            <Button mode="contained-tonal" onPress={addSubtask} loading={addBusy} compact style={{ alignSelf: "center" }}>Add</Button>
          </View>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { margin: 12, marginBottom: 0 },
  sectionTitle: { marginLeft: 12, marginTop: 16, marginBottom: 4, fontWeight: "600", color: "#555" },
});
