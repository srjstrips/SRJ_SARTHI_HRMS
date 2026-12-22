import { useEffect, useState } from "react";
import {
  ScrollView, StyleSheet, View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform,
} from "react-native";
import { api } from "../../api/client";
import DateField from "../../components/DateField";

const BRAND = "#FF8703";
const BRAND_LIGHT = "#FFF4E6";
const INK = "#0F1419";
const TEXT_SECONDARY = "#334155";
const TEXT_MUTED = "#64748B";
const BORDER = "#E2E8F0";

const PRIORITIES = ["low", "medium", "high"] as const;
const webReset = Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null;

type Assignee = { id: number; name: string; designation: string | null; department: { name: string } | null };

export default function NewTaskScreen({ navigation }: any) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [assignedToId, setAssignedToId] = useState(0);
  const [query, setQuery] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("medium");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<Assignee[]>("/tasks/assignees").then((a) => setAssignees(a ?? [])).catch((e) => setErr((e as Error).message));
  }, []);

  const q = query.trim().toLowerCase();
  const shown = (q ? assignees.filter((a) => a.name.toLowerCase().includes(q)) : assignees).slice(0, 50);

  async function submit() {
    if (!title.trim()) { setErr("Title is required"); return; }
    if (!assignedToId) { setErr("Select who to assign this task to"); return; }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) { setErr("Due date must be YYYY-MM-DD"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          assignedToId,
          dueDate: dueDate || undefined,
          priority,
        }),
      });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#FAF7F2" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.label}>Title</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="Task title" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />

          <Text style={s.label}>Description</Text>
          <TextInput value={description} onChangeText={setDescription} placeholder="Optional details" placeholderTextColor="#94A3B8"
            multiline style={[s.input, s.textarea, webReset]} />

          <Text style={s.label}>Assign to ({assignees.length} people)</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder="Search by name" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />
          <ScrollView style={s.pickList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {shown.map((a) => {
              const on = a.id === assignedToId;
              return (
                <TouchableOpacity key={a.id} style={[s.pickRow, on && s.pickRowOn]} onPress={() => setAssignedToId(a.id)} activeOpacity={0.8}>
                  <Text style={[s.pickName, on && { color: "#fff" }]}>{a.name}</Text>
                  {a.department ? <Text style={[s.pickDept, on && { color: "#fff" }]}>{a.department.name}</Text> : null}
                </TouchableOpacity>
              );
            })}
            {shown.length === 0 && <Text style={s.none}>{assignees.length === 0 ? "You can't assign tasks" : "No match"}</Text>}
          </ScrollView>

          <Text style={s.label}>Due date (optional)</Text>
          <DateField value={dueDate} onChange={setDueDate} clearable placeholder="Due date (optional)" />

          <Text style={s.label}>Priority</Text>
          <View style={s.chips}>
            {PRIORITIES.map((p) => {
              const on = priority === p;
              return (
                <TouchableOpacity key={p} style={[s.chip, on && s.chipOn]} onPress={() => setPriority(p)} activeOpacity={0.8}>
                  <Text style={[s.chipText, on && { color: "#fff" }]}>{p.charAt(0).toUpperCase() + p.slice(1)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {err && <Text style={s.err}>{err}</Text>}
          <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy} activeOpacity={0.85}>
            <Text style={s.btnText}>{busy ? "Creating..." : "Create task"}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.cancel}>
            <Text style={s.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { padding: 16 },
  card: { backgroundColor: "#fff", borderRadius: 18, padding: 18, borderWidth: 1, borderColor: BORDER },
  label: { fontSize: 13, fontWeight: "700", color: TEXT_SECONDARY, marginBottom: 8, marginTop: 12 },
  input: { borderWidth: 1.5, borderColor: BORDER, backgroundColor: "#FAF7F2", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14.5, color: INK },
  textarea: { minHeight: 80, textAlignVertical: "top" },
  pickList: { maxHeight: 200, marginTop: 8, borderWidth: 1, borderColor: BORDER, borderRadius: 12 },
  pickRow: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  pickRowOn: { backgroundColor: BRAND },
  pickName: { fontSize: 14, fontWeight: "600", color: INK },
  pickDept: { fontSize: 12, color: TEXT_MUTED, marginTop: 1 },
  none: { padding: 14, color: TEXT_MUTED, textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: BRAND_LIGHT, borderWidth: 1, borderColor: "#FED7AA" },
  chipOn: { backgroundColor: BRAND, borderColor: BRAND },
  chipText: { fontSize: 13, fontWeight: "700", color: BRAND },
  err: { color: "#DC2626", fontSize: 13, marginTop: 12 },
  btn: { backgroundColor: BRAND, borderRadius: 999, paddingVertical: 15, alignItems: "center", marginTop: 20 },
  btnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  cancel: { alignItems: "center", paddingVertical: 12 },
  cancelText: { color: TEXT_MUTED, fontSize: 14, fontWeight: "600" },
});
