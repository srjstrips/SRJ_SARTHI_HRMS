import { useEffect, useMemo, useState } from "react";
import { View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../../api/client";

type Emp = {
  id: number; name: string; username: string; role: string; designation: string | null;
  department: { name: string } | null;
  balance: { casual: number; sick: number; earned: number } | null;
};
const DEFAULTS = { casual: 12, sick: 10, earned: 15 };
const THIS_YEAR = new Date().getFullYear();

export default function LeaveBalancesScreen() {
  const [year, setYear] = useState(THIS_YEAR);
  const [rows, setRows] = useState<Emp[] | null>(null);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [vals, setVals] = useState({ casual: "", sick: "", earned: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setRows(null);
    try { setRows((await api<Emp[]>(`/leave/admin/balances?year=${year}`)) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); setRows([]); }
  }
  useEffect(() => { load(); }, [year]);

  const filtered = useMemo(() => (rows ?? []).filter((r) => (r.name + " " + r.username).toLowerCase().includes(q.trim().toLowerCase())), [rows, q]);

  function startEdit(e: Emp) {
    const b = e.balance ?? DEFAULTS;
    setEditing(e.id);
    setVals({ casual: String(Number(b.casual)), sick: String(Number(b.sick)), earned: String(Number(b.earned)) });
    setErr(null);
  }

  async function save(id: number) {
    const body: Record<string, number> = {};
    for (const k of ["casual", "sick", "earned"] as const) {
      const n = Number(vals[k]);
      if (vals[k].trim() === "" || !Number.isFinite(n) || n < 0 || n > 365) { setErr("Enter valid numbers (0–365)"); return; }
      body[k] = n;
    }
    setBusy(true); setErr(null);
    try {
      await api(`/leave/admin/balances/${id}?year=${year}`, { method: "PATCH", body: JSON.stringify(body) });
      setEditing(null);
      await load();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <View style={s.container}>
      <View style={s.top}>
        <View style={s.yearRow}>
          {[year - 1, year, year + 1].map((y) => (
            <TouchableOpacity key={y} onPress={() => setYear(y)} style={[s.chip, y === year && s.chipOn]}>
              <Text style={[s.chipText, y === year && { color: "#fff" }]}>{y}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Search employee…" placeholderTextColor="#9CA3AF" />
        {err ? <Text style={s.err}>{err}</Text> : null}
      </View>
      {rows === null ? <ActivityIndicator color="#FF8703" size="large" style={{ marginTop: 40 }} /> : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={s.empty}>No employees</Text>}
          renderItem={({ item }) => {
            const b = item.balance ?? DEFAULTS;
            const isEdit = editing === item.id;
            return (
              <View style={s.card}>
                <Text style={s.name}>{item.name} <Text style={s.sub}>@{item.username}</Text></Text>
                <Text style={s.sub}>{item.designation ?? item.role}{item.department ? ` · ${item.department.name}` : ""}{item.balance ? "" : " · default"}</Text>
                {isEdit ? (
                  <View style={{ marginTop: 10 }}>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {(["casual", "sick", "earned"] as const).map((k) => (
                        <View key={k} style={{ flex: 1 }}>
                          <Text style={s.sub}>{k}</Text>
                          <TextInput style={s.input} keyboardType="number-pad" maxLength={3} value={vals[k]} onChangeText={(v) => setVals((x) => ({ ...x, [k]: v }))} />
                        </View>
                      ))}
                    </View>
                    <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                      <TouchableOpacity style={[s.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => save(item.id)}><Text style={s.btnText}>{busy ? "Saving…" : "Save"}</Text></TouchableOpacity>
                      <TouchableOpacity style={s.btnGhost} onPress={() => setEditing(null)}><Text style={s.btnGhostText}>Cancel</Text></TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={s.balRow}>
                    <Text style={s.bal}>Casual {Number(b.casual)}</Text>
                    <Text style={s.bal}>Sick {Number(b.sick)}</Text>
                    <Text style={s.bal}>Earned {Number(b.earned)}</Text>
                    <TouchableOpacity onPress={() => startEdit(item)}><Text style={s.edit}>Edit</Text></TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  top: { backgroundColor: "#fff", padding: 12, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  yearRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 18, backgroundColor: "#F3F4F6" },
  chipOn: { backgroundColor: "#FF8703" },
  chipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
  search: { backgroundColor: "#F9FAFB", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", paddingHorizontal: 12, paddingVertical: 9, color: "#111827" },
  err: { color: "#DC2626", fontSize: 13, marginTop: 8 },
  empty: { textAlign: "center", color: "#6B7280", padding: 30 },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#F3F4F6" },
  name: { fontSize: 15, fontWeight: "600", color: "#111827" },
  sub: { fontSize: 12, color: "#6B7280", fontWeight: "400", textTransform: "capitalize" },
  balRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8 },
  bal: { fontSize: 13, color: "#374151", fontWeight: "600" },
  edit: { color: "#FF8703", fontWeight: "600", marginLeft: "auto" as any },
  input: { backgroundColor: "#F9FAFB", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB", padding: 8, fontSize: 14, color: "#111827", marginTop: 4 },
  btn: { backgroundColor: "#FF8703", borderRadius: 18, paddingHorizontal: 20, paddingVertical: 9 },
  btnText: { color: "#fff", fontWeight: "600" },
  btnGhost: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 18, paddingHorizontal: 20, paddingVertical: 9 },
  btnGhostText: { color: "#374151", fontWeight: "600" },
});
