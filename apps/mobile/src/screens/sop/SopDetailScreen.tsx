import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { SOP_COLOR, SOP_LABEL } from "../SopsScreen";

interface Sop {
  id: number; title: string; sopNo: string; sopDepartment: string; hodApproval: string;
  issueNo?: string | null; revisionNo?: string | null;
  issueDate?: string | null; reviewDate?: string | null; effectiveDate?: string | null;
  purposeObjective: string; scopeText: string; referenceStandard?: string | null; flowchartText?: string | null;
  definitionsJson?: { term: string; meaning: string }[] | null;
  raciJson?: { activity: string; responsible: string; accountable: string; consulted: string; informed: string }[] | null;
  procedureJson?: { srNo: number; what: string; why: string; who: string; when: string; where: string; how: string; tools: string }[] | null;
  hodRemark?: string | null; directorRemark?: string | null;
  owner: { id: number; name: string }; hod?: { name: string } | null; director?: { name: string } | null;
  createdAt: string;
}
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN") : null);

function Block({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return <View style={{ marginTop: 12 }}><Text style={s.label}>{label}</Text><Text style={s.value}>{value}</Text></View>;
}

export default function SopDetailScreen({ route, navigation }: any) {
  const id: number = route.params.id;
  const { user } = useAuth();
  const [sop, setSop] = useState<Sop | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [actErr, setActErr] = useState<string | null>(null);

  async function load() {
    try { setSop(await api<Sop>(`/sops/${id}`)); setErr(null); } catch (e) { setErr((e as Error).message); }
  }
  useEffect(() => { load(); }, [id]);

  if (err && !sop) return <View style={s.center}><Text style={s.err}>{err}</Text></View>;
  if (!sop) return <View style={s.center}><ActivityIndicator color="#FF8703" size="large" /></View>;

  const role = user?.role;
  const stage: "hod" | "director" | null =
    sop.hodApproval === "submitted" && (role === "hod" || role === "super_admin") && sop.owner.id !== user?.id ? "hod"
    : sop.hodApproval === "reviewed" && (role === "director" || role === "super_admin") ? "director" : null;
  const canDelete = role === "super_admin" || (sop.owner.id === user?.id && sop.hodApproval === "draft");

  async function decide(decision: "approve" | "reject") {
    if (decision === "reject" && !remark.trim()) { setActErr("Please add a remark when rejecting"); return; }
    setBusy(true); setActErr(null);
    try {
      await api(`/sops/${id}/${stage}-decision`, { method: "POST", body: JSON.stringify({ decision, remark: remark.trim() || undefined }) });
      setRemark(""); await load();
    } catch (e) { setActErr((e as Error).message); } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true); setActErr(null);
    try { await api(`/sops/${id}`, { method: "DELETE" }); navigation.goBack(); }
    catch (e) { setActErr((e as Error).message); setBusy(false); }
  }

  const c = SOP_COLOR[sop.hodApproval] ?? "#6B7280";
  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <View style={s.rowBetween}>
          <Text style={s.meta}>{sop.sopNo}{sop.issueNo ? ` · Issue ${sop.issueNo}` : ""}{sop.revisionNo ? ` · Rev ${sop.revisionNo}` : ""}</Text>
          <View style={[s.badge, { backgroundColor: c + "22" }]}><Text style={[s.badgeText, { color: c }]}>{SOP_LABEL[sop.hodApproval] ?? sop.hodApproval}</Text></View>
        </View>
        <Text style={s.title}>{sop.title}</Text>
        <Text style={s.meta}>{sop.sopDepartment} · {sop.owner.name} · {fmt(sop.createdAt)}</Text>
        <Block label="Purpose / Objective" value={sop.purposeObjective} />
        <Block label="Scope" value={sop.scopeText} />
        <Block label="Issue date" value={fmt(sop.issueDate)} />
        <Block label="Review date" value={fmt(sop.reviewDate)} />
        <Block label="Effective date" value={fmt(sop.effectiveDate)} />
        <Block label="Reference standards" value={sop.referenceStandard} />
        <Block label="Flowchart" value={sop.flowchartText} />
      </View>

      {!!sop.definitionsJson?.length && (
        <View style={s.card}>
          <Text style={s.section}>Definitions</Text>
          {sop.definitionsJson.map((d, i) => <Text key={i} style={s.value}><Text style={{ fontWeight: "600" }}>{d.term}: </Text>{d.meaning}</Text>)}
        </View>
      )}
      {!!sop.procedureJson?.length && (
        <View style={s.card}>
          <Text style={s.section}>Procedure</Text>
          {sop.procedureJson.map((p, i) => (
            <View key={i} style={{ marginTop: i ? 12 : 4 }}>
              <Text style={s.value}><Text style={{ fontWeight: "600" }}>{p.srNo}. {p.what}</Text></Text>
              <Text style={s.meta}>Why: {p.why} · Who: {p.who} · When: {p.when} · Where: {p.where} · How: {p.how}{p.tools ? ` · Tools: ${p.tools}` : ""}</Text>
            </View>
          ))}
        </View>
      )}
      {!!sop.raciJson?.length && (
        <View style={s.card}>
          <Text style={s.section}>RACI</Text>
          {sop.raciJson.map((r, i) => (
            <View key={i} style={{ marginTop: i ? 10 : 4 }}>
              <Text style={[s.value, { fontWeight: "600" }]}>{r.activity}</Text>
              <Text style={s.meta}>R: {r.responsible} · A: {r.accountable} · C: {r.consulted} · I: {r.informed}</Text>
            </View>
          ))}
        </View>
      )}

      {(sop.hod || sop.hodRemark) && (
        <View style={s.card}><Text style={s.label}>HOD</Text><Text style={s.value}>{sop.hod?.name ?? "—"}</Text>{sop.hodRemark ? <Text style={s.meta}>Remark: {sop.hodRemark}</Text> : null}</View>
      )}
      {(sop.director || sop.directorRemark) && (
        <View style={s.card}><Text style={s.label}>Director</Text><Text style={s.value}>{sop.director?.name ?? "—"}</Text>{sop.directorRemark ? <Text style={s.meta}>Remark: {sop.directorRemark}</Text> : null}</View>
      )}

      {stage && (
        <View style={s.card}>
          <Text style={s.section}>{stage === "hod" ? "HOD review" : "Director approval"}</Text>
          <TextInput style={s.input} multiline value={remark} onChangeText={setRemark} placeholder="Remark (required to reject)" placeholderTextColor="#9CA3AF" />
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity style={[s.btn, { backgroundColor: "#16a34a" }, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => decide("approve")}><Text style={s.btnText}>Approve</Text></TouchableOpacity>
            <TouchableOpacity style={[s.btn, { backgroundColor: "#dc2626" }, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => decide("reject")}><Text style={s.btnText}>Reject</Text></TouchableOpacity>
          </View>
        </View>
      )}
      {actErr ? <Text style={s.err}>{actErr}</Text> : null}
      {canDelete && (
        <TouchableOpacity style={[s.delBtn, busy && { opacity: 0.6 }]} disabled={busy} onPress={remove}><Text style={s.delText}>Delete SOP</Text></TouchableOpacity>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#F3F4F6" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: "600" },
  title: { fontSize: 18, fontWeight: "600", color: "#111827", marginTop: 8 },
  meta: { fontSize: 12, color: "#6B7280", marginTop: 4, lineHeight: 18 },
  label: { fontSize: 12, color: "#6B7280", fontWeight: "600" },
  value: { fontSize: 14, color: "#111827", marginTop: 2, lineHeight: 20 },
  section: { fontSize: 15, fontWeight: "600", color: "#111827", marginBottom: 6 },
  input: { backgroundColor: "#F9FAFB", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, minHeight: 60, textAlignVertical: "top", color: "#111827" },
  btn: { flex: 1, borderRadius: 20, paddingVertical: 11, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "600" },
  err: { color: "#DC2626", fontSize: 13, marginVertical: 8 },
  delBtn: { borderWidth: 1, borderColor: "#FCA5A5", borderRadius: 20, paddingVertical: 11, alignItems: "center", marginTop: 4 },
  delText: { color: "#DC2626", fontWeight: "600" },
});
