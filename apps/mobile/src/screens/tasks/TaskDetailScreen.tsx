import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Chip, Checkbox, TextInput } from "react-native-paper";
import Button from "../../components/Button";
import { api } from "../../api/client";

type Status = "pending" | "in_progress" | "completed" | "cancelled";

interface Task {
  id: number; title: string; description: string | null; status: Status;
  priority: string; taskType: string | null; dueDate: string | null;
  assignedTo?: { id: number; name: string }; assignedBy?: { id: number; name: string };
  subtasks: { id: number; title: string; status: Status }[];
}

const label = (s: string | null | undefined) => (s ?? "").replace(/_/g, " ");

export default function TaskDetailScreen({ route }: any) {
  const { id } = route.params;
  const [task, setTask] = useState<Task | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [newSub, setNewSub] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try { setTask(await api<Task>(`/tasks/${id}`)); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, [id]);

  async function toggleSub(subId: number, status: Status) {
    try {
      await api(`/tasks/subtasks/${subId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: status === "completed" ? "pending" : "completed" }),
      });
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  async function addSubtask() {
    if (!newSub.trim()) return;
    setAddBusy(true);
    try {
      await api(`/tasks/${id}/subtasks`, { method: "POST", body: JSON.stringify({ title: newSub.trim() }) });
      setNewSub("");
      await load();
    } catch (e) { setErr((e as Error).message); } finally { setAddBusy(false); }
  }

  async function updateStatus(status: Status) {
    try {
      await api(`/tasks/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  if (!task) {
    return <Text style={{ textAlign: "center", marginTop: 40, color: err ? "#B91C1C" : undefined }}>{err ?? "Loading…"}</Text>;
  }

  const open = task.status === "pending" || task.status === "in_progress";
  const done = task.subtasks.filter((s) => s.status === "completed").length;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#FBF8F3" }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {err ? <Text style={styles.err}>{err}</Text> : null}
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>{task.title}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <Chip compact>{label(task.status)}</Chip>
            <Chip compact>{task.priority}</Chip>
            {task.taskType ? <Chip compact style={{ backgroundColor: "#e5e7eb" }}>{label(task.taskType)}</Chip> : null}
          </View>
          {task.description ? (
            <Text variant="bodyMedium" style={{ marginTop: 12, color: "#555" }}>{task.description}</Text>
          ) : null}
          <View style={{ marginTop: 12, gap: 4 }}>
            {task.assignedTo && <Text variant="bodySmall" style={{ color: "#888" }}>Assigned to: {task.assignedTo.name}</Text>}
            {task.assignedBy && <Text variant="bodySmall" style={{ color: "#888" }}>Assigned by: {task.assignedBy.name}</Text>}
            {task.dueDate && <Text variant="bodySmall" style={{ color: "#888" }}>Due: {new Date(task.dueDate).toLocaleDateString()}</Text>}
          </View>
        </Card.Content>
        {open && (
          <Card.Actions>
            {task.status === "pending" && (
              <Button compact onPress={() => updateStatus("in_progress")}>Start</Button>
            )}
            <Button compact onPress={() => updateStatus("completed")}>Mark Done</Button>
          </Card.Actions>
        )}
      </Card>

      <Text variant="titleSmall" style={styles.sectionTitle}>
        Subtasks ({done}/{task.subtasks.length})
      </Text>
      <Card style={styles.card}>
        <Card.Content>
          {task.subtasks.map((s) => (
            <View key={s.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 4 }}>
              <Checkbox status={s.status === "completed" ? "checked" : "unchecked"} onPress={() => toggleSub(s.id, s.status)} />
              <Text variant="bodyMedium" style={{ flex: 1, textDecorationLine: s.status === "completed" ? "line-through" : "none", color: s.status === "completed" ? "#aaa" : "#333" }}>
                {s.title}
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <TextInput value={newSub} onChangeText={setNewSub} placeholder="Add subtask…"
              style={{ flex: 1, height: 48 }} />
            <Button mode="contained-tonal" onPress={addSubtask} loading={addBusy} compact style={{ alignSelf: "center" }}>Add</Button>
          </View>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { margin: 12, marginBottom: 0 },
  sectionTitle: { marginLeft: 12, marginTop: 16, marginBottom: 4, fontWeight: "700", color: "#555" },
  err: { color: "#B91C1C", textAlign: "center", marginTop: 12, marginHorizontal: 12 },
});
