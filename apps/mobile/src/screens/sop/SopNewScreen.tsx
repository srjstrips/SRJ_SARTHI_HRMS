import { useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { api } from "../../api/client";
import { pickFile, uploadPresigned, type Picked } from "../../api/files";

const DOC_TYPES = [
  "application/pdf", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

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
  const [mode, setMode] = useState<"form" | "import">("form");
  const [file, setFile] = useState<Picked | null>(null);

  // Same as web /sops/new "Import file": upload the document, then register it as an SOP.
  async function importFile() {
    setErr(null);
    if (!file) return setErr("Pick a file");
    if (!(form.sopDepartment ?? "").trim() || !(form.sopNo ?? "").trim()) return setErr("Department and SOP No are required");
    setBusy(true);
    try {
      const up = await uploadPresigned(file, "sop");
      await api("/sops/import", { method: "POST", body: JSON.stringify({ title: file.name, department: form.sopDepartment.trim(), sopNo: form.sopNo.trim(), pdfKey: up.key }) });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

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
      <View style={{ flexDirection: "row", gap: 10 }}>
        {([["form", "Fill form"], ["import", "Import file"]] as const).map(([m, l]) => (
          <TouchableOpacity key={m} onPress={() => { setMode(m); setErr(null); }} style={[s.seg, mode === m && s.segOn]} accessibilityState={{ selected: mode === m }}>
            <Text style={[s.segText, mode === m && { color: "#fff" }]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {mode === "import" ? (
        <View>
          {FIELDS.filter((f) => f.key === "sopNo" || f.key === "sopDepartment").map((f) => (
            <View key={f.key}>
              <Text style={s.label}>{f.label}</Text>
              <TextInput style={s.input} value={form[f.key] ?? ""} onChangeText={(v) => setForm((x) => ({ ...x, [f.key]: v }))} />
            </View>
          ))}
          <Text style={s.label}>File (PDF, Word or Excel) *</Text>
          <TouchableOpacity style={s.btnGhost} onPress={async () => { try { setFile(await pickFile(DOC_TYPES)); } catch (e) { setErr((e as Error).message); } }}>
            <Text style={s.btnGhostText} numberOfLines={1}>{file ? file.name : "Choose file"}</Text>
          </TouchableOpacity>
          {err ? <Text style={s.err}>{err}</Text> : null}
          <TouchableOpacity style={[s.btn, { marginTop: 14, flex: 0 }, busy && { opacity: 0.6 }]} disabled={busy} onPress={importFile}>
            <Text style={s.btnText}>{busy ? "Uploading…" : "Import SOP"}</Text>
          </TouchableOpacity>
        </View>
      ) : (<>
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
      </>)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  label: { fontSize: 15, color: "#44403C", fontWeight: "700", marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E7E1D8", padding: 12, fontSize: 15, color: "#1C1917" },
  hint: { fontSize: 15, color: "#57534E", marginTop: 14 },
  err: { color: "#B91C1C", fontSize: 15, marginTop: 10 },
  btn: { flex: 1, backgroundColor: "#C2410C", borderRadius: 24, paddingVertical: 13, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  btnGhost: { flex: 1, borderWidth: 1, borderColor: "#E7E1D8", backgroundColor: "#fff", borderRadius: 24, paddingVertical: 13, alignItems: "center" },
  btnGhostText: { color: "#44403C", fontWeight: "700" },
  seg: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: "#E7E1D8", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  segOn: { backgroundColor: "#C2410C", borderColor: "#C2410C" },
  segText: { fontSize: 15, fontWeight: "700", color: "#44403C" },
});
