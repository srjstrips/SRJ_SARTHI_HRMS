import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from "react-native";

export type Option = { id: number; label: string; sub?: string };

export default function SelectList({ label, options, value, onChange, placeholder }: {
  label: string; options: Option[]; value: number | null; onChange: (id: number | null) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const selected = options.find((o) => o.id === value);
  const filtered = options.filter((o) => (o.label + " " + (o.sub ?? "")).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TouchableOpacity style={s.box} onPress={() => setOpen(!open)}>
        <Text style={selected ? s.val : s.ph} numberOfLines={1}>{selected ? selected.label : placeholder ?? "Select…"}</Text>
        <Text style={s.caret}>{open ? "▲" : "▼"}</Text>
      </TouchableOpacity>
      {open && (
        <View style={s.panel}>
          <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Search…" placeholderTextColor="#9CA3AF" />
          <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {filtered.length === 0 && <Text style={s.none}>No matches</Text>}
            {filtered.map((o) => (
              <TouchableOpacity key={o.id} style={s.opt} onPress={() => { onChange(o.id); setOpen(false); setQ(""); }}>
                <Text style={s.optText}>{o.label}</Text>
                {o.sub ? <Text style={s.optSub}>{o.sub}</Text> : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 12, color: "#6B7280", marginBottom: 6, fontWeight: "500" },
  box: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#F9FAFB", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11 },
  val: { color: "#111827", fontSize: 14, flex: 1 },
  ph: { color: "#9CA3AF", fontSize: 14, flex: 1 },
  caret: { color: "#6B7280", fontSize: 12, marginLeft: 8 },
  panel: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, marginTop: 6, backgroundColor: "#fff", padding: 8 },
  search: { backgroundColor: "#F9FAFB", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB", padding: 8, fontSize: 13, marginBottom: 6, color: "#111827" },
  none: { textAlign: "center", color: "#9CA3AF", padding: 10, fontSize: 13 },
  opt: { paddingVertical: 9, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  optText: { fontSize: 14, color: "#111827" },
  optSub: { fontSize: 12, color: "#6B7280", marginTop: 1 },
});
