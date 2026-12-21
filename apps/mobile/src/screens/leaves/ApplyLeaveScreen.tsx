import { useState } from "react";
import {
  ScrollView, StyleSheet, View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../api/client";

const BRAND = "#FF8703";
const BRAND_LIGHT = "#FFF4E6";
const INK = "#0F1419";
const TEXT_SECONDARY = "#334155";
const TEXT_MUTED = "#64748B";
const BORDER = "#E2E8F0";

const LEAVE_TYPES = [
  { value: "casual", label: "Casual", icon: "sunny-outline" },
  { value: "sick", label: "Sick", icon: "medkit-outline" },
  { value: "earned", label: "Earned", icon: "ribbon-outline" },
  { value: "unpaid", label: "Unpaid", icon: "wallet-outline" },
];

const webReset = Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null;

export default function ApplyLeaveScreen({ navigation }: any) {
  const [type, setType] = useState("casual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!startDate || !endDate || !reason.trim()) { setErr("All fields required"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/leave/apply", {
        method: "POST",
        body: JSON.stringify({ type, startDate, endDate, reason }),
      });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#FAF7F2" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.label}>Leave type</Text>
          <View style={s.chips}>
            {LEAVE_TYPES.map((t) => {
              const on = type === t.value;
              return (
                <TouchableOpacity key={t.value} style={[s.chip, on && s.chipOn]} onPress={() => setType(t.value)} activeOpacity={0.8}>
                  <Ionicons name={t.icon as any} size={16} color={on ? "#fff" : BRAND} />
                  <Text style={[s.chipText, on && { color: "#fff" }]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={s.row2}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Start date</Text>
              <TextInput value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>End date</Text>
              <TextInput value={endDate} onChangeText={setEndDate} placeholder="YYYY-MM-DD" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />
            </View>
          </View>

          <Text style={s.label}>Reason</Text>
          <TextInput value={reason} onChangeText={setReason} placeholder="Why do you need this leave?" placeholderTextColor="#94A3B8"
            multiline style={[s.input, s.textarea, webReset]} />

          {err && <Text style={s.err}>{err}</Text>}
          <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy} activeOpacity={0.85}>
            <Text style={s.btnText}>{busy ? "Submitting..." : "Submit Application"}</Text>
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
  label: { fontSize: 13, fontWeight: "700", color: TEXT_SECONDARY, marginBottom: 8, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: BRAND_LIGHT, borderWidth: 1, borderColor: "#FED7AA" },
  chipOn: { backgroundColor: BRAND, borderColor: BRAND },
  chipText: { fontSize: 13, fontWeight: "700", color: BRAND },
  row2: { flexDirection: "row", gap: 10, marginBottom: 12 },
  input: { borderWidth: 1.5, borderColor: BORDER, backgroundColor: "#FAF7F2", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14.5, color: INK },
  textarea: { minHeight: 110, textAlignVertical: "top" },
  err: { color: "#DC2626", fontSize: 13, marginTop: 10 },
  btn: { backgroundColor: BRAND, borderRadius: 999, paddingVertical: 15, alignItems: "center", marginTop: 18 },
  btnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  cancel: { alignItems: "center", paddingVertical: 12 },
  cancelText: { color: TEXT_MUTED, fontSize: 14, fontWeight: "600" },
});
