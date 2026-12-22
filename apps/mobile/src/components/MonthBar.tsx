import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function MonthBar({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  function shift(dir: -1 | 1) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + dir, 1);
    onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return (
    <View style={s.row}>
      <TouchableOpacity onPress={() => shift(-1)} style={s.arrow}><Text style={s.arrowText}>‹</Text></TouchableOpacity>
      <Text style={s.label}>{new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Text>
      <TouchableOpacity onPress={() => shift(1)} style={s.arrow}><Text style={s.arrowText}>›</Text></TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#fff", paddingHorizontal: 20, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  arrow: { padding: 8 },
  arrowText: { fontSize: 22, color: "#FF8703", fontWeight: "600" },
  label: { fontSize: 15, fontWeight: "600", color: "#111827" },
});
