import { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import SelectList from "../../components/SelectList";
import ConfirmButton from "../../components/ConfirmButton";

type Company = { id: number; name: string; shortName?: string | null };
type UserBasic = { id: number; name: string; username: string; role: string };
type CompanyAssign = { userId: number; companyId: number; user: UserBasic };
type Dept = { id: number; name: string; subDepartments: { id: number; name: string }[] };
type HodAssign = {
  hodUserId: number; subDepartmentId: number;
  hodUser: UserBasic; subDepartment: { id: number; name: string; department: { id: number; name: string } };
};

export default function AssignmentsScreen() {
  const [tab, setTab] = useState<"company" | "hod">("company");
  return (
    <View style={s.container}>
      <View style={s.tabs}>
        {([["company", "Company assign"], ["hod", "HOD assign"]] as const).map(([k, l]) => (
          <TouchableOpacity key={k} style={[s.tab, tab === k && s.tabOn]} onPress={() => setTab(k)}>
            <Text style={[s.tabText, tab === k && { color: "#C2410C" }]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === "company" ? <CompanyTab /> : <HodTab />}
    </View>
  );
}

function CompanyTab() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [users, setUsers] = useState<UserBasic[]>([]);
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [rows, setRows] = useState<CompanyAssign[]>([]);
  const [userId, setUserId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<Company[]>("/masters/companies").then((c) => setCompanies(c ?? [])).catch((e) => setErr(e.message));
    api<{ items: UserBasic[] }>("/users").then((d) => setUsers(d.items ?? [])).catch((e) => setErr(e.message));
  }, []);

  async function loadRows(cid: number) {
    setLoading(true);
    try { setRows((await api<CompanyAssign[]>(`/masters/company-assignments?companyId=${cid}`)) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }
  useEffect(() => { if (companyId) loadRows(companyId); else setRows([]); }, [companyId]);

  const assigned = new Set(rows.map((r) => r.userId));
  const options = users.filter((u) => !assigned.has(u.id)).map((u) => ({ id: u.id, label: u.name, sub: `@${u.username} · ${u.role}` }));

  async function mutate(method: "POST" | "DELETE", uid: number) {
    if (!companyId) return;
    setBusy(true); setErr(null);
    try {
      await api("/masters/company-assignments", { method, body: JSON.stringify({ userId: uid, companyId }) });
      setUserId(null);
      await loadRows(companyId);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={s.hint}>Assign employees to a company — HR/HOD only see their own company's employees.</Text>
      <SelectList label="Company" placeholder="Select company" value={companyId} onChange={setCompanyId}
        options={companies.map((c) => ({ id: c.id, label: c.name }))} />
      {err ? <Text style={s.err}>{err}</Text> : null}
      {companyId && (
        <>
          <SelectList label="Add employee" placeholder="Select employee" value={userId} onChange={setUserId} options={options} />
          <TouchableOpacity style={[s.btn, (busy || !userId) && { opacity: 0.5 }]} disabled={busy || !userId} onPress={() => userId && mutate("POST", userId)}>
            <Text style={s.btnText}>{busy ? "Working…" : "Add to company"}</Text>
          </TouchableOpacity>
          <Text style={s.section}>Assigned ({rows.length})</Text>
          {loading ? <ActivityIndicator color="#C2410C" /> : rows.length === 0 ? <Text style={s.empty}>No employees assigned</Text> : rows.map((r) => (
            <View key={r.userId} style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowText}>{r.user.name}</Text>
                <Text style={s.sub}>@{r.user.username} · {r.user.role}</Text>
              </View>
              <ConfirmButton label="Remove" disabled={busy} onConfirm={() => mutate("DELETE", r.userId)} />
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function HodTab() {
  const [rows, setRows] = useState<HodAssign[]>([]);
  const [hods, setHods] = useState<UserBasic[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [hodId, setHodId] = useState<number | null>(null);
  const [subId, setSubId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function loadRows() {
    try { setRows((await api<HodAssign[]>("/masters/hod-assignments")) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }
  useEffect(() => {
    Promise.all([
      loadRows(),
      api<{ items: UserBasic[] }>("/users?role=hod").then((d) => setHods(d.items ?? [])),
      api<Company[]>("/masters/companies").then((c) => setCompanies(c ?? [])),
    ]).catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    setSubId(null);
    if (!companyId) { setDepts([]); return; }
    api<Dept[]>(`/masters/departments?companyId=${companyId}`).then((d) => setDepts(d ?? [])).catch((e) => setErr(e.message));
  }, [companyId]);

  const subOptions = useMemo(
    () => depts.flatMap((d) => d.subDepartments.map((sd) => ({ id: sd.id, label: `${d.name} → ${sd.name}` }))), [depts]);

  const grouped = useMemo(() => {
    const m: Record<number, { hod: UserBasic; subs: HodAssign[] }> = {};
    rows.forEach((r) => { (m[r.hodUserId] ??= { hod: r.hodUser, subs: [] }).subs.push(r); });
    return Object.values(m);
  }, [rows]);

  async function mutate(method: "POST" | "DELETE", hodUserId: number, subDepartmentId: number) {
    setBusy(true); setErr(null);
    try {
      await api("/masters/hod-assignments", { method, body: JSON.stringify({ hodUserId, subDepartmentId }) });
      if (method === "POST") { setHodId(null); setSubId(null); }
      await loadRows();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  if (loading) return <View style={{ padding: 40 }}><ActivityIndicator color="#C2410C" size="large" /></View>;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={s.hint}>Map HODs to sub-departments — a HOD only sees employees of their sub-departments.</Text>
      <View style={s.card}>
        <Text style={s.section}>New HOD assignment</Text>
        <SelectList label="HOD" placeholder="Select HOD" value={hodId} onChange={setHodId}
          options={hods.map((u) => ({ id: u.id, label: u.name, sub: `@${u.username}` }))} />
        <SelectList label="Company (filter)" placeholder="Select company" value={companyId} onChange={setCompanyId}
          options={companies.map((c) => ({ id: c.id, label: c.name }))} />
        <SelectList label="Sub-department" placeholder={companyId ? "Select sub-department" : "Pick a company first"} value={subId} onChange={setSubId} options={subOptions} />
        <TouchableOpacity style={[s.btn, (busy || !hodId || !subId) && { opacity: 0.5 }]} disabled={busy || !hodId || !subId}
          onPress={() => hodId && subId && mutate("POST", hodId, subId)}>
          <Text style={s.btnText}>{busy ? "Working…" : "Assign HOD"}</Text>
        </TouchableOpacity>
      </View>
      {err ? <Text style={s.err}>{err}</Text> : null}
      <Text style={s.section}>Current assignments</Text>
      {grouped.length === 0 ? <Text style={s.empty}>No assignments yet</Text> : grouped.map(({ hod, subs }) => (
        <View key={hod.id} style={s.card}>
          <Text style={s.rowText}>{hod.name} <Text style={s.sub}>@{hod.username}</Text></Text>
          {subs.map((a) => (
            <View key={a.subDepartmentId} style={s.subRow}>
              <Text style={s.subText}>{a.subDepartment.department.name} → {a.subDepartment.name}</Text>
              <ConfirmButton label="Remove" disabled={busy} onConfirm={() => mutate("DELETE", hod.id, a.subDepartmentId)} />
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  tabs: { flexDirection: "row", backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E7E1D8" },
  tab: { flex: 1, paddingVertical: 12, alignItems: "center" },
  tabOn: { borderBottomWidth: 2, borderBottomColor: "#C2410C" },
  tabText: { fontSize: 16, fontWeight: "700", color: "#57534E" },
  hint: { fontSize: 15, color: "#57534E", marginBottom: 14, lineHeight: 18 },
  err: { color: "#B91C1C", fontSize: 16, marginVertical: 8 },
  btn: { backgroundColor: "#C2410C", borderRadius: 22, paddingVertical: 12, alignItems: "center", marginTop: 4 },
  btnText: { color: "#fff", fontWeight: "700" },
  section: { fontSize: 16, fontWeight: "700", color: "#1C1917", marginTop: 16, marginBottom: 8 },
  empty: { textAlign: "center", color: "#57534E", padding: 24 },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: "#F5F5F4" },
  rowText: { fontSize: 16, fontWeight: "700", color: "#1C1917" },
  sub: { fontSize: 15, color: "#57534E", fontWeight: "400" },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#F5F5F4" },
  subRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  subText: { fontSize: 16, color: "#4B5563", flex: 1 },
});
