import { useState } from "react";
import { ScrollView, StyleSheet, View, KeyboardAvoidingView, Platform } from "react-native";
import { Text, TextInput, Button, SegmentedButtons, HelperText } from "react-native-paper";
import { api } from "../../api/client";

const LEAVE_TYPES = [
  { value: "casual", label: "Casual" },
  { value: "sick", label: "Sick" },
  { value: "earned", label: "Earned" },
  { value: "unpaid", label: "Unpaid" },
];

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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.sectionTitle}>Leave Type</Text>
        <SegmentedButtons value={type} onValueChange={setType} buttons={LEAVE_TYPES} />

        <TextInput label="Start Date (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate}
          placeholder="2025-01-15" style={styles.input} />
        <TextInput label="End Date (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate}
          placeholder="2025-01-17" style={styles.input} />
        <TextInput label="Reason" value={reason} onChangeText={setReason} multiline numberOfLines={3}
          style={styles.input} />

        {err && <HelperText type="error">{err}</HelperText>}
        <Button mode="contained" onPress={submit} loading={busy} disabled={busy} style={styles.btn}>
          Submit Application
        </Button>
        <Button mode="text" onPress={() => navigation.goBack()} style={{ marginTop: 8 }}>Cancel</Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  sectionTitle: { marginBottom: 8, fontWeight: "600" },
  input: { marginTop: 12 },
  btn: { marginTop: 20 },
});
