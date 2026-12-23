import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";

interface Detail {
  id: number; refId: string; ideaTitle: string; descriptionOfIdea: string;
  benefitsDetails: string; implementationSuggestions: string;
  categoriesJson: string[]; benefitsJson: string[];
  supportingDataNote?: string | null; additionalComments?: string | null;
  signatureName: string; contactNumber: string; teamVisibility: string; status: string;
  submittedDate: string; ownerId: number;
  owner: { id: number; name: string };
  hod?: { name: string } | null; hodRemark?: string | null; hodDecidedAt?: string | null;
  director?: { name: string } | null; directorRemark?: string | null; directorDecidedAt?: string | null;
  externalContributors: { id: number; name: string; role?: string | null; email?: string | null }[];
  attachments: { id: number; fileName: string }[];
}

const COLORS: Record<string, string> = {
  submitted: "#92400E", hod_approved: "#2563eb", hod_rejected: "#B91C1C",
  director_approved: "#15803D", director_rejected: "#B91C1C",
};
const LABELS: Record<string, string> = {
  submitted: "Submitted", hod_approved: "HOD Approved", hod_rejected: "HOD Rejected",
  director_approved: "Director Approved", director_rejected: "Director Rejected",
};
const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN");

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value}</Text>
    </View>
  );
}

export default function KaizenDetailScreen({ route }: any) {
  const id: number = route.params.id;
  const { user } = useAuth();
  const [k, setK] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [actErr, setActErr] = useState<string | null>(null);

  async function load() {
    try { setK(await api<Detail>(`/kaizen/${id}`)); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }
  useEffect(() => { load(); }, [id]);

  if (err && !k) return <View style={s.center}><Text style={s.err}>{err}</Text></View>;
  if (!k) return <View style={s.center}><ActivityIndicator color="#C2410C" size="large" /></View>;

  const role = user?.role;
  const canHod = k.status === "submitted" && (role === "hod" || role === "super_admin") && k.ownerId !== user?.id;
  const canDirector = k.status === "hod_approved" && (role === "director" || role === "super_admin");

  async function decide(path: "hod-decide" | "director-approve", approved: boolean) {
    setBusy(true); setActErr(null);
    try {
      await api(`/kaizen/${id}/${path}`, {
        method: "POST",
        body: JSON.stringify({ approved, remark: remark.trim() || undefined }),
      });
      setRemark("");
      await load();
    } catch (e) { setActErr((e as Error).message); } finally { setBusy(false); }
  }

  const color = COLORS[k.status] ?? "#57534E";
  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <View style={s.rowBetween}>
          <Text style={s.ref}>{k.refId}</Text>
          <View style={[s.badge, { backgroundColor: color + "22" }]}><Text style={[s.badgeText, { color }]}>{LABELS[k.status] ?? k.status}</Text></View>
        </View>
        <Text style={s.title}>{k.ideaTitle}</Text>
        <Text style={s.meta}>{k.owner?.name} · {fmt(k.submittedDate)} · {k.teamVisibility}</Text>
        <Field label="Description" value={k.descriptionOfIdea} />
        <Field label="Categories" value={k.categoriesJson?.join(", ")} />
        <Field label="Benefits" value={k.benefitsJson?.join(", ")} />
        <Field label="Benefits details" value={k.benefitsDetails} />
        <Field label="Implementation suggestions" value={k.implementationSuggestions} />
        <Field label="Supporting data" value={k.supportingDataNote} />
        <Field label="Additional comments" value={k.additionalComments} />
        <Field label="Contact" value={k.contactNumber} />
        <Field label="Signature" value={k.signatureName} />
        {k.externalContributors?.length > 0 && (
          <Field label="External contributors" value={k.externalContributors.map((e) => `${e.name}${e.role ? ` (${e.role})` : ""}`).join(", ")} />
        )}
        {k.attachments?.length > 0 && <Field label="Attachments" value={k.attachments.map((a) => a.fileName).join(", ")} />}
      </View>

      {k.hod && (
        <View style={s.card}>
          <Text style={s.label}>HOD decision</Text>
          <Text style={s.value}>{k.hod.name}{k.hodDecidedAt ? ` · ${fmt(k.hodDecidedAt)}` : ""}</Text>
          {k.hodRemark ? <Text style={s.meta}>Remark: {k.hodRemark}</Text> : null}
        </View>
      )}
      {k.director && (
        <View style={s.card}>
          <Text style={s.label}>Director decision</Text>
          <Text style={s.value}>{k.director.name}{k.directorDecidedAt ? ` · ${fmt(k.directorDecidedAt)}` : ""}</Text>
          {k.directorRemark ? <Text style={s.meta}>Remark: {k.directorRemark}</Text> : null}
        </View>
      )}

      {(canHod || canDirector) && (
        <View style={s.card}>
          <Text style={s.sectionTitle}>{canHod ? "HOD decision" : "Director decision"}</Text>
          <TextInput style={s.input} multiline value={remark} onChangeText={setRemark}
            placeholder="Remark (optional)" placeholderTextColor="#57534E" />
          {actErr ? <Text style={s.err}>{actErr}</Text> : null}
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity style={[s.btn, { backgroundColor: "#15803D" }, busy && { opacity: 0.6 }]} disabled={busy}
              onPress={() => decide(canHod ? "hod-decide" : "director-approve", true)}>
              <Text style={s.btnText}>{canDirector ? "Final approve" : "Approve"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.btn, { backgroundColor: "#B91C1C" }, busy && { opacity: 0.6 }]} disabled={busy}
              onPress={() => decide(canHod ? "hod-decide" : "director-approve", false)}>
              <Text style={s.btnText}>Reject</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#F5F5F4" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  ref: { fontSize: 17, color: "#57534E" },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 17, fontWeight: "700" },
  title: { fontSize: 19, fontWeight: "700", color: "#1C1917", marginTop: 8 },
  meta: { fontSize: 17, color: "#57534E", marginTop: 4 },
  label: { fontSize: 17, color: "#57534E", fontWeight: "700" },
  value: { fontSize: 17, color: "#1C1917", marginTop: 2, lineHeight: 20 },
  sectionTitle: { fontSize: 17, fontWeight: "700", color: "#1C1917", marginBottom: 8 },
  input: { backgroundColor: "#FBF8F3", borderRadius: 10, borderWidth: 1, borderColor: "#E7E1D8", padding: 10, minHeight: 60, textAlignVertical: "top", color: "#1C1917" },
  btn: { flex: 1, borderRadius: 20, paddingVertical: 11, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  err: { color: "#B91C1C", fontSize: 17, marginTop: 8 },
});
