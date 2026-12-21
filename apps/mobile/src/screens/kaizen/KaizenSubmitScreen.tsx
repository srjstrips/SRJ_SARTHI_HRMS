import { useState } from "react";
import {
  ScrollView, StyleSheet, View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform,
} from "react-native";
import { api } from "../../api/client";

const BRAND = "#FF8703";
const BRAND_LIGHT = "#FFF4E6";
const INK = "#0F1419";
const TEXT_SECONDARY = "#334155";
const TEXT_MUTED = "#64748B";
const BORDER = "#E2E8F0";

const CATEGORIES = ["safety", "quality", "cost", "delivery", "morale", "environment"];
const webReset = Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null;

export default function KaizenSubmitScreen({ navigation }: any) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("quality");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!title.trim() || !description.trim()) { setErr("Title and description required"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/kaizen", { method: "POST", body: JSON.stringify({ title, description, category }) });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#FAF7F2" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.label}>Title</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="Short name for your idea" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />

          <Text style={s.label}>Description</Text>
          <TextInput value={description} onChangeText={setDescription} placeholder="Describe the improvement and its benefit..." placeholderTextColor="#94A3B8"
            multiline style={[s.input, s.textarea, webReset]} />

          <Text style={s.label}>Category</Text>
          <View style={s.chips}>
            {CATEGORIES.map((c) => {
              const on = category === c;
              return (
                <TouchableOpacity key={c} style={[s.chip, on && s.chipOn]} onPress={() => setCategory(c)} activeOpacity={0.8}>
                  <Text style={[s.chipText, on && { color: "#fff" }]}>{c.charAt(0).toUpperCase() + c.slice(1)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {err && <Text style={s.err}>{err}</Text>}
          <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy} activeOpacity={0.85}>
            <Text style={s.btnText}>{busy ? "Submitting..." : "Submit Kaizen"}</Text>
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
  label: { fontSize: 13, fontWeight: "700", color: TEXT_SECONDARY, marginBottom: 8, marginTop: 8 },
  input: { borderWidth: 1.5, borderColor: BORDER, backgroundColor: "#FAF7F2", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14.5, color: INK },
  textarea: { minHeight: 120, textAlignVertical: "top" },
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
