import { useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { api } from "../../api/client";
import DateField from "../../components/DateField";

const ROLES = ["", "employee", "hod", "hr", "director", "super_admin"];
const ROLE_LABEL: Record<string, string> = { "": "All", employee: "Employees", hod: "HODs", hr: "HR", director: "Directors", super_admin: "Admins" };

export default function NoticeNewScreen({ navigation }: any) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function post() {
    if (!title.trim() || !content.trim()) { setErr("Title and content are required"); return; }
    if (expires.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(expires.trim())) { setErr("Expiry must be YYYY-MM-DD"); return; }
    setBusy(true); setErr(null);
    try {
      await api("/notices", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(), content: content.trim(),
          targetRole: targetRole || undefined, expiresAt: expires.trim() || undefined,
        }),
      });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={s.label}>Title *</Text>
      <TextInput style={s.input} value={title} onChangeText={setTitle} placeholderTextColor="#9CA3AF" />
      <Text style={s.label}>Content *</Text>
      <TextInput style={[s.input, { minHeight: 120, textAlignVertical: "top" }]} multiline value={content} onChangeText={setContent} placeholderTextColor="#9CA3AF" />
      <Text style={s.label}>Send to</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ROLES.map((r) => (
          <TouchableOpacity key={r || "all"} onPress={() => setTargetRole(r)} style={[s.chip, targetRole === r && s.chipOn]}>
            <Text style={[s.chipText, targetRole === r && { color: "#fff" }]}>{ROLE_LABEL[r]}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={s.label}>Expires (optional)</Text>
      <DateField value={expires} onChange={setExpires} clearable placeholder="Expiry date (optional)" />
      {err ? <Text style={s.err}>{err}</Text> : null}
      <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={post}>
        <Text style={s.btnText}>{busy ? "Posting…" : "Post notice"}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  label: { fontSize: 13, color: "#374151", fontWeight: "500", marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, fontSize: 14, color: "#111827" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#F3F4F6" },
  chipOn: { backgroundColor: "#FF8703" },
  chipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
  err: { color: "#DC2626", fontSize: 13, marginTop: 12 },
  btn: { backgroundColor: "#FF8703", borderRadius: 24, paddingVertical: 13, alignItems: "center", marginTop: 20 },
  btnText: { color: "#fff", fontWeight: "600" },
});
