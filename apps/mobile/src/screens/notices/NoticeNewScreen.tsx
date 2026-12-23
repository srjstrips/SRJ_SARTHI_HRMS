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
      <TextInput style={s.input} value={title} onChangeText={setTitle} placeholderTextColor="#57534E" />
      <Text style={s.label}>Content *</Text>
      <TextInput style={[s.input, { minHeight: 120, textAlignVertical: "top" }]} multiline value={content} onChangeText={setContent} placeholderTextColor="#57534E" />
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
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  label: { fontSize: 16, color: "#44403C", fontWeight: "700", marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E7E1D8", padding: 12, fontSize: 16, color: "#1C1917" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#F5F5F4" },
  chipOn: { backgroundColor: "#C2410C" },
  chipText: { fontSize: 16, fontWeight: "700", color: "#44403C" },
  err: { color: "#B91C1C", fontSize: 16, marginTop: 12 },
  btn: { backgroundColor: "#C2410C", borderRadius: 24, paddingVertical: 13, alignItems: "center", marginTop: 20 },
  btnText: { color: "#fff", fontWeight: "700" },
});
