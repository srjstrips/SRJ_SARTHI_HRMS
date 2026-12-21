import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Modal, Dimensions, Alert,
} from "react-native";
import { api } from "../api/client";

const { width } = Dimensions.get("window");
const sc = (n: number) => Math.round((width / 375) * n);

type Sop = {
  id: number; title: string; sopNo: string; sopDepartment: string;
  hodApproval: string;
  owner: { id: number; name: string };
  hod: { id: number; name: string } | null;
  director: { id: number; name: string } | null;
  createdAt: string;
};

const STATUS_COLOR: Record<string, string> = {
  draft: "#6B7280", submitted: "#2563EB", reviewed: "#D97706",
  approved: "#16A34A", hod_rejected: "#DC2626", director_rejected: "#DC2626",
};
const STATUS_BG: Record<string, string> = {
  draft: "#F3F4F6", submitted: "#DBEAFE", reviewed: "#FEF3C7",
  approved: "#DCFCE7", hod_rejected: "#FEE2E2", director_rejected: "#FEE2E2",
};

export default function SopsScreen({ navigation }: any) {
  const [sops, setSops] = useState<Sop[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      setSops(await api<Sop[]>("/sops"));
      if (typeof window !== "undefined") setRole(localStorage.getItem("role"));
    } catch { } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function decide(id: number, kind: "hod" | "director", decision: "approve" | "reject") {
    let remark = "";
    if (decision === "reject") {
      // On mobile use Alert.prompt (iOS only) or skip remark
      remark = "";
    }
    setBusy(id);
    try {
      await api(`/sops/${id}/${kind}-decision`, { method: "POST", body: JSON.stringify({ decision, remark }) });
      await load();
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>SOPs</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowNew(true)}>
          <Text style={styles.addBtnText}>+ New SOP</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#EA580C" size="large" /></View>
      ) : sops.length === 0 ? (
        <View style={styles.center}><Text style={styles.emptyText}>No SOPs yet</Text></View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {sops.map((s) => (
            <View key={s.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sopNo}>{s.sopNo}</Text>
                  <Text style={styles.sopTitle}>{s.title}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: STATUS_BG[s.hodApproval] ?? "#F3F4F6" }]}>
                  <Text style={[styles.statusText, { color: STATUS_COLOR[s.hodApproval] ?? "#6B7280" }]}>
                    {s.hodApproval.replace("_", " ")}
                  </Text>
                </View>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.meta}>📂 {s.sopDepartment}</Text>
                <Text style={styles.meta}>👤 {s.owner.name}</Text>
              </View>
              <Text style={styles.date}>{new Date(s.createdAt).toLocaleDateString("en-IN")}</Text>

              {/* HOD actions */}
              {role === "hod" && s.hodApproval === "submitted" && (
                <View style={styles.actionRow}>
                  <TouchableOpacity style={[styles.approveBtn, busy === s.id && { opacity: 0.5 }]}
                    onPress={() => decide(s.id, "hod", "approve")} disabled={busy === s.id}>
                    <Text style={styles.approveBtnText}>✓ Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.rejectBtn, busy === s.id && { opacity: 0.5 }]}
                    onPress={() => decide(s.id, "hod", "reject")} disabled={busy === s.id}>
                    <Text style={styles.rejectBtnText}>✕ Reject</Text>
                  </TouchableOpacity>
                </View>
              )}
              {["director", "super_admin"].includes(role ?? "") && s.hodApproval === "reviewed" && (
                <View style={styles.actionRow}>
                  <TouchableOpacity style={[styles.approveBtn, busy === s.id && { opacity: 0.5 }]}
                    onPress={() => decide(s.id, "director", "approve")} disabled={busy === s.id}>
                    <Text style={styles.approveBtnText}>✓ Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.rejectBtn, busy === s.id && { opacity: 0.5 }]}
                    onPress={() => decide(s.id, "director", "reject")} disabled={busy === s.id}>
                    <Text style={styles.rejectBtnText}>✕ Reject</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      <NewSopModal visible={showNew} onClose={() => setShowNew(false)} onCreated={() => { setShowNew(false); load(); }} />
    </View>
  );
}

function NewSopModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", sopNo: "", sopDepartment: "", content: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!form.title.trim() || !form.sopNo.trim()) return setErr("Title and SOP number required");
    setBusy(true); setErr(null);
    try {
      await api("/sops", { method: "POST", body: JSON.stringify(form) });
      setForm({ title: "", sopNo: "", sopDepartment: "", content: "" });
      onCreated();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modal}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>New SOP</Text>
          <TouchableOpacity onPress={onClose}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          {[
            { label: "Title *", key: "title" },
            { label: "SOP Number *", key: "sopNo" },
            { label: "Department", key: "sopDepartment" },
          ].map(({ label, key }) => (
            <View key={key}>
              <Text style={styles.fieldLabel}>{label}</Text>
              <TextInput
                style={styles.input}
                value={(form as any)[key]}
                onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
                placeholder={label}
                placeholderTextColor="#9CA3AF"
              />
            </View>
          ))}
          <Text style={styles.fieldLabel}>Content</Text>
          <TextInput
            style={[styles.input, { minHeight: sc(120), textAlignVertical: "top" }]}
            value={form.content}
            onChangeText={(v) => setForm((f) => ({ ...f, content: v }))}
            placeholder="SOP content…"
            placeholderTextColor="#9CA3AF"
            multiline
          />
          {err && <Text style={styles.errText}>{err}</Text>}
          <TouchableOpacity style={[styles.submitBtn, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy}>
            <Text style={styles.submitBtnText}>{busy ? "Creating…" : "Create SOP"}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  topBar: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: "#fff", padding: sc(16), borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  topTitle: { fontSize: sc(17), fontWeight: "700", color: "#111827" },
  addBtn: { backgroundColor: "#EA580C", borderRadius: sc(20), paddingHorizontal: sc(16), paddingVertical: sc(7) },
  addBtnText: { color: "#fff", fontWeight: "600", fontSize: sc(13) },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: sc(14), color: "#6B7280" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F3F4F6",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", marginBottom: sc(8) },
  sopNo: { fontSize: sc(11), color: "#6B7280", fontWeight: "500", marginBottom: 2 },
  sopTitle: { fontSize: sc(15), fontWeight: "600", color: "#111827" },
  statusBadge: { borderRadius: sc(12), paddingHorizontal: sc(10), paddingVertical: sc(3), marginLeft: sc(8) },
  statusText: { fontSize: sc(11), fontWeight: "600", textTransform: "capitalize" },
  metaRow: { flexDirection: "row", gap: sc(12), marginBottom: sc(4) },
  meta: { fontSize: sc(12), color: "#6B7280" },
  date: { fontSize: sc(11), color: "#9CA3AF" },
  actionRow: { flexDirection: "row", gap: sc(8), marginTop: sc(12) },
  approveBtn: { flex: 1, backgroundColor: "#DCFCE7", borderRadius: sc(20), paddingVertical: sc(8), alignItems: "center" },
  approveBtnText: { color: "#16A34A", fontWeight: "600", fontSize: sc(13) },
  rejectBtn: { flex: 1, backgroundColor: "#FEE2E2", borderRadius: sc(20), paddingVertical: sc(8), alignItems: "center" },
  rejectBtnText: { color: "#DC2626", fontWeight: "600", fontSize: sc(13) },
  modal: { flex: 1, backgroundColor: "#fff" },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: sc(20), borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  modalTitle: { fontSize: sc(18), fontWeight: "700", color: "#111827" },
  modalClose: { fontSize: sc(18), color: "#6B7280", padding: sc(4) },
  modalBody: { padding: sc(20), paddingBottom: sc(40) },
  fieldLabel: { fontSize: sc(13), color: "#374151", fontWeight: "500", marginBottom: sc(6) },
  input: {
    backgroundColor: "#F9FAFB", borderRadius: sc(12), borderWidth: 1,
    borderColor: "#E5E7EB", padding: sc(12), fontSize: sc(14), color: "#111827", marginBottom: sc(14),
  },
  errText: { color: "#DC2626", fontSize: sc(13), marginBottom: sc(8) },
  submitBtn: { backgroundColor: "#EA580C", borderRadius: sc(26), paddingVertical: sc(14), alignItems: "center", marginTop: sc(8) },
  submitBtnText: { color: "#fff", fontWeight: "700", fontSize: sc(15) },
});
