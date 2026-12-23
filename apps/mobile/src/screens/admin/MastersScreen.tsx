import { useEffect, useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import ConfirmButton from "../../components/ConfirmButton";

type Tab = "companies" | "departments" | "designations";
type Company = { id: number; name: string; shortName?: string | null };
type Dept = { id: number; name: string; subDepartments: { id: number; name: string }[] };
type Desig = { id: number; name: string };

export default function MastersScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("departments");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [desigs, setDesigs] = useState<Desig[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [subName, setSubName] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  async function loadCompanies() {
    const c = await api<Company[]>("/masters/companies");
    setCompanies(c ?? []);
    setCompanyId((cur) => cur ?? c?.[0]?.id ?? null);
  }
  async function loadTab() {
    setLoading(true);
    try {
      if (tab === "companies") await loadCompanies();
      else if (tab === "designations") setDesigs((await api<Desig[]>("/masters/designations")) ?? []);
      else {
        if (companies.length === 0) await loadCompanies();
        if (companyId) setDepts((await api<Dept[]>(`/masters/departments?companyId=${companyId}`)) ?? []);
        else setDepts([]);
      }
      setErr(null);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }
  useEffect(() => { loadTab(); }, [tab, companyId]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setErr(null);
    try { await fn(); await loadTab(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  function add() {
    const n = name.trim();
    if (!n) return;
    if (tab === "departments" && !companyId) { setErr("Select a company first"); return; }
    const body = tab === "companies" ? { name: n, shortName: short.trim() || undefined }
      : tab === "departments" ? { name: n, companyId } : { name: n };
    run(async () => { await api(`/masters/${tab}`, { method: "POST", body: JSON.stringify(body) }); setName(""); setShort(""); });
  }
  const del = (path: string) => run(() => api(path, { method: "DELETE" }));
  const addSub = (deptId: number) => {
    const n = (subName[deptId] ?? "").trim();
    if (!n) return;
    run(async () => {
      await api("/masters/sub-departments", { method: "POST", body: JSON.stringify({ name: n, departmentId: deptId }) });
      setSubName((m) => ({ ...m, [deptId]: "" }));
    });
  };

  const canDeleteCompany = user?.role === "super_admin";
  const TABS: { k: Tab; l: string }[] = [{ k: "departments", l: "Departments" }, { k: "designations", l: "Designations" }, { k: "companies", l: "Companies" }];

  return (
    <View style={s.container}>
      <View style={s.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.k} style={[s.tab, tab === t.k && s.tabOn]} onPress={() => { setTab(t.k); setErr(null); setName(""); }}>
            <Text style={[s.tabText, tab === t.k && { color: "#C2410C" }]}>{t.l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {tab === "departments" && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {companies.map((c) => (
              <TouchableOpacity key={c.id} onPress={() => setCompanyId(c.id)} style={[s.chip, companyId === c.id && s.chipOn]}>
                <Text style={[s.chipText, companyId === c.id && { color: "#fff" }]}>{c.shortName || c.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View style={s.addRow}>
          <TextInput style={[s.input, { flex: 1 }]} value={name} onChangeText={setName} placeholder={`Add ${tab === "companies" ? "company" : tab === "departments" ? "department" : "designation"}…`} placeholderTextColor="#57534E" onSubmitEditing={add} />
          {tab === "companies" && <TextInput style={[s.input, { width: 90 }]} value={short} onChangeText={setShort} placeholder="Short" placeholderTextColor="#57534E" />}
          <TouchableOpacity style={[s.addBtn, (busy || !name.trim()) && { opacity: 0.5 }]} disabled={busy || !name.trim()} onPress={add}><Text style={s.addText}>Add</Text></TouchableOpacity>
        </View>
        {err ? <Text style={s.err}>{err}</Text> : null}

        {loading ? <ActivityIndicator color="#C2410C" style={{ marginTop: 30 }} /> : (
          <>
            {tab === "companies" && (companies.length === 0 ? <Text style={s.empty}>No companies yet</Text> : companies.map((c) => (
              <View key={c.id} style={s.row}>
                <Text style={s.rowText}>{c.name}{c.shortName ? ` (${c.shortName})` : ""}</Text>
                {canDeleteCompany && <ConfirmButton disabled={busy} onConfirm={() => del(`/masters/companies/${c.id}`)} />}
              </View>
            )))}
            {tab === "designations" && (desigs.length === 0 ? <Text style={s.empty}>No designations yet</Text> : desigs.map((d) => (
              <View key={d.id} style={s.row}>
                <Text style={s.rowText}>{d.name}</Text>
                <ConfirmButton disabled={busy} onConfirm={() => del(`/masters/designations/${d.id}`)} />
              </View>
            )))}
            {tab === "departments" && (depts.length === 0 ? <Text style={s.empty}>{companyId ? "No departments in this company" : "No company selected"}</Text> : depts.map((d) => (
              <View key={d.id} style={s.card}>
                <View style={s.rowBetween}>
                  <Text style={s.deptName}>{d.name}</Text>
                  <ConfirmButton disabled={busy} onConfirm={() => del(`/masters/departments/${d.id}`)} />
                </View>
                {d.subDepartments.map((sd) => (
                  <View key={sd.id} style={s.subRow}>
                    <Text style={s.subText}>↳ {sd.name}</Text>
                    <ConfirmButton label="Remove" disabled={busy} onConfirm={() => del(`/masters/sub-departments/${sd.id}`)} />
                  </View>
                ))}
                <View style={[s.addRow, { marginTop: 8 }]}>
                  <TextInput style={[s.input, { flex: 1 }]} value={subName[d.id] ?? ""} onChangeText={(v) => setSubName((m) => ({ ...m, [d.id]: v }))} placeholder="Add sub-department…" placeholderTextColor="#57534E" />
                  <TouchableOpacity style={s.addBtn} disabled={busy} onPress={() => addSub(d.id)}><Text style={s.addText}>Add</Text></TouchableOpacity>
                </View>
              </View>
            )))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  tabs: { flexDirection: "row", backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E7E1D8" },
  tab: { flex: 1, paddingVertical: 12, alignItems: "center" },
  tabOn: { borderBottomWidth: 2, borderBottomColor: "#C2410C" },
  tabText: { fontSize: 17, fontWeight: "700", color: "#57534E" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#F5F5F4", marginRight: 8 },
  chipOn: { backgroundColor: "#C2410C" },
  chipText: { fontSize: 17, fontWeight: "700", color: "#44403C" },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E7E1D8", paddingHorizontal: 12, paddingVertical: 9, fontSize: 17, color: "#1C1917" },
  addBtn: { backgroundColor: "#C2410C", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  addText: { color: "#fff", fontWeight: "700", fontSize: 17 },
  err: { color: "#B91C1C", fontSize: 17, marginTop: 8 },
  empty: { textAlign: "center", color: "#57534E", padding: 30 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#fff", borderRadius: 12, padding: 12, marginTop: 8, borderWidth: 1, borderColor: "#F5F5F4" },
  rowText: { fontSize: 17, color: "#1C1917", flex: 1 },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginTop: 10, borderWidth: 1, borderColor: "#F5F5F4" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  deptName: { fontSize: 17, fontWeight: "700", color: "#1C1917", flex: 1 },
  subRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4, paddingLeft: 6 },
  subText: { fontSize: 17, color: "#4B5563", flex: 1 },
});
