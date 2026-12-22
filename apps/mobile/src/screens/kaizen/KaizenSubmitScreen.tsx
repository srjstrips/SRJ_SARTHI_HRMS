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

const CATEGORIES = [
  { v: "cost_reduction", label: "Cost Reduction" },
  { v: "process_improvement", label: "Process Improvement" },
  { v: "safety_enhancement", label: "Safety Enhancement" },
  { v: "quality_improvement", label: "Quality Improvement" },
  { v: "other", label: "Other" },
];
const BENEFITS = [
  { v: "cost_savings", label: "Cost Savings" },
  { v: "increased_efficiency", label: "Increased Efficiency" },
  { v: "improved_safety", label: "Improved Safety" },
  { v: "enhanced_quality", label: "Enhanced Quality" },
  { v: "other", label: "Other" },
];
const VISIBILITY = ["private", "team", "public"] as const;

const webReset = Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null;
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function KaizenSubmitScreen({ navigation }: any) {
  const [categories, setCategories] = useState<string[]>([]);
  const [benefits, setBenefits] = useState<string[]>([]);
  const [ideaTitle, setIdeaTitle] = useState("");
  const [descriptionOfIdea, setDescription] = useState("");
  const [benefitsDetails, setBenefitsDetails] = useState("");
  const [implementationSuggestions, setSuggestions] = useState("");
  const [signatureName, setSignatureName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [teamVisibility, setVisibility] = useState<(typeof VISIBILITY)[number]>("team");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (categories.length === 0) { setErr("Select at least one category"); return; }
    if (benefits.length === 0) { setErr("Select at least one benefit"); return; }
    if (ideaTitle.trim().length < 3) { setErr("Title must be at least 3 characters"); return; }
    if (descriptionOfIdea.trim().length < 10) { setErr("Description must be at least 10 characters"); return; }
    if (benefitsDetails.trim().length < 3) { setErr("Benefit details are required"); return; }
    if (implementationSuggestions.trim().length < 10) { setErr("Implementation suggestions must be at least 10 characters"); return; }
    if (!signatureName.trim()) { setErr("Your name is required"); return; }
    if (!/^\d{10}$/.test(contactNumber)) { setErr("Enter a valid 10-digit contact number"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/kaizen", {
        method: "POST",
        body: JSON.stringify({
          categories, benefits,
          ideaTitle: ideaTitle.trim(),
          descriptionOfIdea: descriptionOfIdea.trim(),
          benefitsDetails: benefitsDetails.trim(),
          implementationSuggestions: implementationSuggestions.trim(),
          signatureName: signatureName.trim(),
          submittedDate: new Date().toISOString().slice(0, 10),
          contactNumber,
          isOriginal: true,
          teamVisibility,
        }),
      });
      navigation.goBack();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const chips = (opts: { v: string; label: string }[], sel: string[], set: (v: string[]) => void) => (
    <View style={s.chips}>
      {opts.map((o) => {
        const on = sel.includes(o.v);
        return (
          <TouchableOpacity key={o.v} style={[s.chip, on && s.chipOn]} onPress={() => set(toggle(sel, o.v))} activeOpacity={0.8}>
            <Text style={[s.chipText, on && { color: "#fff" }]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#FAF7F2" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.label}>Categories</Text>
          {chips(CATEGORIES, categories, setCategories)}

          <Text style={s.label}>Benefits</Text>
          {chips(BENEFITS, benefits, setBenefits)}

          <Text style={s.label}>Idea title</Text>
          <TextInput value={ideaTitle} onChangeText={setIdeaTitle} placeholder="Short name for your idea" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />

          <Text style={s.label}>Description of idea</Text>
          <TextInput value={descriptionOfIdea} onChangeText={setDescription} placeholder="Describe the improvement..." placeholderTextColor="#94A3B8"
            multiline style={[s.input, s.textarea, webReset]} />

          <Text style={s.label}>Benefit details</Text>
          <TextInput value={benefitsDetails} onChangeText={setBenefitsDetails} placeholder="What will improve and by how much?" placeholderTextColor="#94A3B8"
            multiline style={[s.input, s.textarea, webReset]} />

          <Text style={s.label}>Implementation suggestions</Text>
          <TextInput value={implementationSuggestions} onChangeText={setSuggestions} placeholder="How can this be implemented?" placeholderTextColor="#94A3B8"
            multiline style={[s.input, s.textarea, webReset]} />

          <Text style={s.label}>Your name</Text>
          <TextInput value={signatureName} onChangeText={setSignatureName} placeholder="Name" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />

          <Text style={s.label}>Contact number</Text>
          <TextInput value={contactNumber} onChangeText={(t) => setContactNumber(t.replace(/\D/g, ""))} maxLength={10}
            keyboardType="phone-pad" placeholder="10-digit mobile number" placeholderTextColor="#94A3B8" style={[s.input, webReset]} />

          <Text style={s.label}>Visibility</Text>
          <View style={s.chips}>
            {VISIBILITY.map((v) => {
              const on = teamVisibility === v;
              return (
                <TouchableOpacity key={v} style={[s.chip, on && s.chipOn]} onPress={() => setVisibility(v)} activeOpacity={0.8}>
                  <Text style={[s.chipText, on && { color: "#fff" }]}>{v.charAt(0).toUpperCase() + v.slice(1)}</Text>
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
  label: { fontSize: 13, fontWeight: "700", color: TEXT_SECONDARY, marginBottom: 8, marginTop: 12 },
  input: { borderWidth: 1.5, borderColor: BORDER, backgroundColor: "#FAF7F2", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14.5, color: INK },
  textarea: { minHeight: 90, textAlignVertical: "top" },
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
