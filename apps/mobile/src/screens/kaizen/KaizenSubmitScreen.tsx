import { useState } from "react";
import { ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { Text, TextInput, Button, HelperText } from "react-native-paper";
import { api } from "../../api/client";

const CATEGORIES = ["safety", "quality", "cost", "delivery", "morale", "environment"];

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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="titleMedium" style={styles.heading}>Submit Kaizen</Text>

        <TextInput label="Title" value={title} onChangeText={setTitle} style={styles.input} />
        <TextInput label="Description" value={description} onChangeText={setDescription}
          multiline numberOfLines={4} style={styles.input} />

        <Text variant="labelMedium" style={{ marginTop: 16, marginBottom: 8 }}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          {CATEGORIES.map((c) => (
            <Button key={c} mode={category === c ? "contained" : "outlined"} compact
              onPress={() => setCategory(c)} style={{ marginRight: 8 }}>
              {c}
            </Button>
          ))}
        </ScrollView>

        {err && <HelperText type="error">{err}</HelperText>}
        <Button mode="contained" onPress={submit} loading={busy} disabled={busy} style={styles.btn}>
          Submit
        </Button>
        <Button mode="text" onPress={() => navigation.goBack()} style={{ marginTop: 8 }}>Cancel</Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  heading: { fontWeight: "bold", marginBottom: 16 },
  input: { marginTop: 10 },
  btn: { marginTop: 20 },
});
