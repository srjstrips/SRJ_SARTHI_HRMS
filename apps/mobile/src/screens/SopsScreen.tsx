import { useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from "react-native";
import { api } from "../api/client";

type Sop = {
  id: number; title: string; sopNo: string; sopDepartment: string; hodApproval: string;
  owner: { id: number; name: string }; createdAt: string;
};

export const SOP_COLOR: Record<string, string> = {
  draft: "#6B7280", submitted: "#2563EB", reviewed: "#D97706",
  approved: "#16A34A", hod_rejected: "#DC2626", director_rejected: "#DC2626",
};
export const SOP_LABEL: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", reviewed: "HOD reviewed",
  approved: "Approved", hod_rejected: "HOD rejected", director_rejected: "Director rejected",
};

export default function SopsScreen({ navigation }: any) {
  const [sops, setSops] = useState<Sop[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { setSops((await api<Sop[]>("/sops")) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); setSops((s) => s ?? []); }
  }
  useEffect(() => {
    load();
    return navigation.addListener("focus", load);
  }, []);

  return (
    <View style={s.container}>
      <View style={s.topBar}>
        <Text style={s.topTitle}>SOPs</Text>
        <TouchableOpacity style={s.addBtn} onPress={() => navigation.navigate("SopNew")}>
          <Text style={s.addBtnText}>+ New SOP</Text>
        </TouchableOpacity>
      </View>
      {sops === null ? (
        <View style={s.center}><ActivityIndicator color="#FF8703" size="large" /></View>
      ) : (
        <FlatList
          data={sops}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          ListEmptyComponent={<Text style={[s.empty, err ? { color: "#DC2626" } : null]}>{err ?? "No SOPs yet"}</Text>}
          renderItem={({ item }) => {
            const c = SOP_COLOR[item.hodApproval] ?? "#6B7280";
            return (
              <TouchableOpacity style={s.card} onPress={() => navigation.navigate("SopDetail", { id: item.id })}>
                <View style={s.rowBetween}>
                  <Text style={s.sopNo}>{item.sopNo}</Text>
                  <View style={[s.badge, { backgroundColor: c + "22" }]}>
                    <Text style={[s.badgeText, { color: c }]}>{SOP_LABEL[item.hodApproval] ?? item.hodApproval}</Text>
                  </View>
                </View>
                <Text style={s.title}>{item.title}</Text>
                <Text style={s.meta}>{item.sopDepartment} · {item.owner?.name} · {new Date(item.createdAt).toLocaleDateString("en-IN")}</Text>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#fff", padding: 16, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  topTitle: { fontSize: 16, fontWeight: "600", color: "#111827" },
  addBtn: { backgroundColor: "#FF8703", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 7 },
  addBtnText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { textAlign: "center", color: "#6B7280", marginTop: 40 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#F3F4F6" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sopNo: { fontSize: 12, color: "#6B7280", fontWeight: "600" },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: "600" },
  title: { fontSize: 15, fontWeight: "600", color: "#111827", marginTop: 6 },
  meta: { fontSize: 12, color: "#6B7280", marginTop: 4 },
});
