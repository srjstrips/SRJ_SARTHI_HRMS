import { useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { api } from "../../api/client";

const FIELDS: { key: string; label: string; required?: boolean; multiline?: boolean }[] = [
  { key: "title", label: "SOP title *", required: true },
  { key: "sopNo", label: "SOP No *", required: true },
  { key: "sopDepartment", label: "Department *", required: true },
  { key: "issueNo", label: "Issue No" },
  { key: "revisionNo", label: "Revision No" },
  { key: "purposeObjective", label: "Purpose / Objective *", required: true, multiline: true },
  { key: "scopeText", label: "Scope *", required: true, multiline: true },
  { key: "referenceStandard", label: "Reference standards" },
];

export default function SopNewScreen({ navigation }: any) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(submit: boolean) {
    for (const f of FIELDS) if (f.required && !(form[f.key] ?? "").trim()) { setErr(`${f.label.replace(" *", "")} is required`); return; }
    if ((form.title ?? "").trim().length < 3) { setErr("Title must be at least 3 characters"); return; }
    const body: Record<string, unknown> = { submit };
    for (const f of FIELDS) { const v = (form[f.key] ?? "").trim(); if (v) body[f.key] = v; }
    setBusy(true); setErr(null);
    try { await api("/sops", { method: "POST", body: JSON.stringify(body) }); navigation.goBack(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {FIELDS.map((f) => (
        <View key={f.key}>
          <Text style={s.label}>{f.label}</Text>
          <TextInput
            style={[s.input, f.multiline && { minHeight: 80, textAlignVertical: "top" }]}
            multiline={f.multiline}
            value={form[f.key] ?? ""}
            onChangeText={(v) => setForm((x) => ({ ...x, [f.key]: v }))}
            placeholderTextColor="#9CA3AF"
          />
        </View>
      ))}
      <Text style={s.hint}>Procedure steps, RACI and definitions can be added from the web.</Text>
      {err ? <Text style={s.err}>{err}</Text> : null}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
        <TouchableOpacity style={[s.btnGhost, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => save(false)}>
          <Text style={s.btnGhostText}>Save draft</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => save(true)}>
          <Text style={s.btnText}>{busy ? "Saving…" : "Submit for review"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  label: { fontSize: 13, color: "#374151", fontWeight: "500", marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, fontSize: 14, color: "#111827" },
  hint: { fontSize: 12, color: "#6B7280", marginTop: 14 },
  err: { color: "#DC2626", fontSize: 13, marginTop: 10 },
  btn: { flex: 1, backgroundColor: "#FF8703", borderRadius: 24, paddingVertical: 13, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "600" },
  btnGhost: { flex: 1, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#fff", borderRadius: 24, paddingVertical: 13, alignItems: "center" },
  btnGhostText: { color: "#374151", fontWeight: "600" },
});
