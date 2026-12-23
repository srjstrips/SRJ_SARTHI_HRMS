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
            placeholderTextColor="#57534E"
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
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  label: { fontSize: 17, color: "#44403C", fontWeight: "700", marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E7E1D8", padding: 12, fontSize: 17, color: "#1C1917" },
  hint: { fontSize: 17, color: "#57534E", marginTop: 14 },
  err: { color: "#B91C1C", fontSize: 17, marginTop: 10 },
  btn: { flex: 1, backgroundColor: "#C2410C", borderRadius: 24, paddingVertical: 13, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  btnGhost: { flex: 1, borderWidth: 1, borderColor: "#E7E1D8", backgroundColor: "#fff", borderRadius: 24, paddingVertical: 13, alignItems: "center" },
  btnGhostText: { color: "#44403C", fontWeight: "700" },
});
