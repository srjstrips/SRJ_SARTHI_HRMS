import { useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { api } from "../../api/client";

const FREQ = ["daily", "weekly", "monthly"] as const;
const ROLES = ["", "employee", "hod", "hr", "director"];
const ROLE_LABEL: Record<string, string> = { "": "Everyone", employee: "Employees", hod: "HODs", hr: "HR", director: "Directors" };

export default function ChecklistNewScreen({ navigation }: any) {
  const [title, setTitle] = useState("");
  const [freq, setFreq] = useState<(typeof FREQ)[number]>("daily");
  const [role, setRole] = useState("");
  const [items, setItems] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    const clean = items.map((i) => i.trim()).filter(Boolean);
    if (title.trim().length < 2) { setErr("Title must be at least 2 characters"); return; }
    if (clean.length === 0) { setErr("Add at least one item"); return; }
    setBusy(true); setErr(null);
    try {
      await api("/checklists", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), frequency: freq, targetRole: role || undefined, items: clean }),
      });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={s.label}>Title *</Text>
      <TextInput style={s.input} value={title} onChangeText={setTitle} placeholderTextColor="#57534E" />

      <Text style={s.label}>Frequency</Text>
      <View style={s.chips}>
        {FREQ.map((f) => (
          <TouchableOpacity key={f} onPress={() => setFreq(f)} style={[s.chip, freq === f && s.chipOn]}>
            <Text style={[s.chipText, freq === f && { color: "#fff" }]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={s.label}>For</Text>
      <View style={s.chips}>
        {ROLES.map((r) => (
          <TouchableOpacity key={r || "all"} onPress={() => setRole(r)} style={[s.chip, role === r && s.chipOn]}>
            <Text style={[s.chipText, role === r && { color: "#fff" }]}>{ROLE_LABEL[r]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={s.label}>Items *</Text>
      {items.map((it, i) => (
        <View key={i} style={s.itemRow}>
          <TextInput style={[s.input, { flex: 1 }]} value={it} placeholder={`Item ${i + 1}`} placeholderTextColor="#57534E"
            onChangeText={(v) => setItems((arr) => arr.map((x, j) => (j === i ? v : x)))} />
          {items.length > 1 && (
            <TouchableOpacity onPress={() => setItems((arr) => arr.filter((_, j) => j !== i))} style={{ padding: 8 }}>
              <Text style={{ color: "#B91C1C", fontSize: 19 }}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
      <TouchableOpacity onPress={() => setItems((a) => [...a, ""])} style={{ paddingVertical: 8 }}>
        <Text style={{ color: "#C2410C", fontWeight: "700" }}>+ Add item</Text>
      </TouchableOpacity>

      {err ? <Text style={s.err}>{err}</Text> : null}
      <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={save}>
        <Text style={s.btnText}>{busy ? "Saving…" : "Create checklist"}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  label: { fontSize: 16, color: "#44403C", fontWeight: "700", marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E7E1D8", padding: 12, fontSize: 16, color: "#1C1917" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#F5F5F4" },
  chipOn: { backgroundColor: "#C2410C" },
  chipText: { fontSize: 16, fontWeight: "700", color: "#44403C", textTransform: "capitalize" },
  itemRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  err: { color: "#B91C1C", fontSize: 16, marginTop: 12 },
  btn: { backgroundColor: "#C2410C", borderRadius: 24, paddingVertical: 13, alignItems: "center", marginTop: 16 },
  btnText: { color: "#fff", fontWeight: "700" },
});
