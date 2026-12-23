import { useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl, TextInput, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api/client";

type Sop = {
  id: number; title: string; sopNo: string; sopDepartment: string; hodApproval: string;
  owner: { id: number; name: string }; createdAt: string;
};

export const SOP_COLOR: Record<string, string> = {
  draft: "#44403C", submitted: "#1E40AF", reviewed: "#92400E",
  approved: "#166534", hod_rejected: "#B91C1C", director_rejected: "#B91C1C",
};
export const SOP_LABEL: Record<string, string> = {
  draft: "Draft", submitted: "Waiting for HOD", reviewed: "Waiting for director",
  approved: "Approved", hod_rejected: "Rejected by HOD", director_rejected: "Rejected by director",
};

export default function SopsScreen({ navigation }: any) {
  const [sops, setSops] = useState<Sop[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("All");

  async function load() {
    try { setSops((await api<Sop[]>("/sops")) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); setSops((s) => s ?? []); }
  }
  useEffect(() => {
    load();
    return navigation.addListener("focus", load);
  }, []);

  // Display only: "5) Motor check" -> "Motor check".
  const clean = (t: string) => t.replace(/^\s*\d+\s*[).]\s*/, "").trim();
  const depts = Array.from(new Set((sops ?? []).map((x) => x.sopDepartment).filter(Boolean))).sort();
  const shown = (sops ?? []).filter((x) => {
    if (dept === "Waiting sign-off") { if (x.hodApproval !== "submitted" && x.hodApproval !== "reviewed") return false; }
    else if (dept !== "All" && x.sopDepartment !== dept) return false;
    const n = q.trim().toLowerCase();
    return !n || `${x.title} ${x.sopNo} ${x.owner?.name ?? ""}`.toLowerCase().includes(n);
  });

  return (
    <View style={s.container}>
      <View style={s.topBar}>
        <Text style={s.topTitle}>SOPs</Text>
        <TouchableOpacity style={s.addBtn} onPress={() => navigation.navigate("SopNew")}>
          <Text style={s.addBtnText}>+ Add SOP</Text>
        </TouchableOpacity>
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
        <TextInput value={q} onChangeText={setQ} placeholder="Search: motor, transformer, panel…" placeholderTextColor="#78716C" accessibilityLabel="Search SOPs" style={s.search} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {["All", ...depts, "Waiting sign-off"].map((d) => (
            <TouchableOpacity key={d} onPress={() => setDept(d)} accessibilityRole="button" style={[s.pill, dept === d && s.pillOn]}>
              <Text style={[s.pillTxt, dept === d && { color: "#fff" }]}>{d}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      {sops === null ? (
        <View style={s.center}><ActivityIndicator color="#C2410C" size="large" /></View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          ListEmptyComponent={<Text style={[s.empty, err ? { color: "#B91C1C" } : null]}>{err ?? (sops && sops.length ? "No SOP matches your search" : "No SOPs yet")}</Text>}
          renderItem={({ item }) => {
            const c = SOP_COLOR[item.hodApproval] ?? "#57534E";
            return (
              <TouchableOpacity style={s.card} onPress={() => navigation.navigate("SopDetail", { id: item.id })} accessibilityRole="button">
                <View style={s.docIcon}><Ionicons name="document-text-outline" size={26} color="#9A3412" /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.title}>{clean(item.title)}</Text>
                  <Text style={s.meta}>{item.sopNo || "—"} · <Text style={{ color: c, fontWeight: "700" }}>{SOP_LABEL[item.hodApproval] ?? item.hodApproval}</Text></Text>
                  <Text style={s.meta}>{item.sopDepartment} · {item.owner?.name} · {new Date(item.createdAt).toLocaleDateString("en-IN")}</Text>
                </View>
                <Ionicons name="chevron-forward" size={26} color="#57534E" />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#fff", padding: 16, borderBottomWidth: 1, borderBottomColor: "#F5F5F4" },
  topTitle: { fontSize: 17, fontWeight: "700", color: "#1C1917" },
  addBtn: { backgroundColor: "#C2410C", borderRadius: 12, paddingHorizontal: 18, minHeight: 48, justifyContent: "center" },
  search: { minHeight: 56, borderRadius: 12, borderWidth: 2, borderColor: "#D6CFC4", backgroundColor: "#fff", paddingHorizontal: 14, fontSize: 18, color: "#1C1917" },
  pill: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24, borderWidth: 2, borderColor: "#E7E1D8", backgroundColor: "#fff", justifyContent: "center" },
  pillOn: { backgroundColor: "#C2410C", borderColor: "#C2410C" },
  pillTxt: { fontSize: 17, fontWeight: "700", color: "#1C1917" },
  docIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: "#FFF1E6", alignItems: "center", justifyContent: "center" },
  addBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { textAlign: "center", color: "#57534E", marginTop: 40 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#E7E1D8" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sopNo: { fontSize: 15, color: "#57534E", fontWeight: "700" },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 15, fontWeight: "700" },
  title: { fontSize: 19, fontWeight: "700", color: "#1C1917" },
  meta: { fontSize: 15, color: "#57534E", marginTop: 4 },
});
