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
  submitted: "#d97706", hod_approved: "#2563eb", hod_rejected: "#dc2626",
  director_approved: "#16a34a", director_rejected: "#dc2626",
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
  if (!k) return <View style={s.center}><ActivityIndicator color="#FF8703" size="large" /></View>;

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

  const color = COLORS[k.status] ?? "#6B7280";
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
            placeholder="Remark (optional)" placeholderTextColor="#9CA3AF" />
          {actErr ? <Text style={s.err}>{actErr}</Text> : null}
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity style={[s.btn, { backgroundColor: "#16a34a" }, busy && { opacity: 0.6 }]} disabled={busy}
              onPress={() => decide(canHod ? "hod-decide" : "director-approve", true)}>
              <Text style={s.btnText}>{canDirector ? "Final approve" : "Approve"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.btn, { backgroundColor: "#dc2626" }, busy && { opacity: 0.6 }]} disabled={busy}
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
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#F3F4F6" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  ref: { fontSize: 12, color: "#6B7280" },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  title: { fontSize: 18, fontWeight: "700", color: "#111827", marginTop: 8 },
  meta: { fontSize: 12, color: "#6B7280", marginTop: 4 },
  label: { fontSize: 12, color: "#6B7280", fontWeight: "600" },
  value: { fontSize: 14, color: "#111827", marginTop: 2, lineHeight: 20 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#111827", marginBottom: 8 },
  input: { backgroundColor: "#F9FAFB", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, minHeight: 60, textAlignVertical: "top", color: "#111827" },
  btn: { flex: 1, borderRadius: 20, paddingVertical: 11, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  err: { color: "#DC2626", fontSize: 13, marginTop: 8 },
});
