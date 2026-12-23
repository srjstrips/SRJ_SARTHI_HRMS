import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Modal, Dimensions, Switch,
} from "react-native";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import Sheet from "../components/Sheet";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

type Complaint = {
  id: number; title: string; description: string;
  status: "open" | "in_review" | "resolved" | "closed";
  isAnonymous: boolean; createdAt: string;
  user: { id: number; name: string };
};

const CAN_RESOLVE = ["super_admin", "director", "hr", "hod"];
const STATUS_COLOR: Record<string, string> = {
  open: "#D97706", in_review: "#2563EB", resolved: "#16A34A", closed: "#6B7280",
};
const STATUS_BG: Record<string, string> = {
  open: "#FEF3C7", in_review: "#DBEAFE", resolved: "#DCFCE7", closed: "#F3F4F6",
};
const NEXT_STATUS: Record<string, Complaint["status"][]> = {
  open: ["in_review", "closed"], in_review: ["resolved", "closed"], resolved: ["closed"], closed: [],
};

export default function ComplaintsScreen() {
  const { user } = useAuth();
  const role = user?.role ?? null;
  const [list, setList] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true); setErr(null);
    try {
      const data = await api<Complaint[]>("/complaints");
      setList(data ?? []);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function setStatus(id: number, status: Complaint["status"]) {
    try {
      await api(`/complaints/${id}/status`, { method: "POST", body: JSON.stringify({ status }) });
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <View style={styles.container}>
      {/* Header action */}
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Complaints</Text>
        <TouchableOpacity style={styles.newBtn} onPress={() => setShowNew(true)}>
          <Text style={styles.newBtnText}>+ Raise</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#FF8703" size="large" /></View>
      ) : err ? (
        <View style={styles.center}>
          <Text style={styles.errText}>{err}</Text>
          <TouchableOpacity onPress={load} style={styles.retryBtn}><Text style={styles.retryText}>Retry</Text></TouchableOpacity>
        </View>
      ) : list.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>No complaints visible to you</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {list.map((c) => (
            <View key={c.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{c.title}</Text>
                  <Text style={styles.cardMeta}>
                    By {c.isAnonymous ? "Anonymous" : c.user.name} · {new Date(c.createdAt).toLocaleDateString("en-IN")}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: STATUS_BG[c.status] }]}>
                  <Text style={[styles.statusText, { color: STATUS_COLOR[c.status] }]}>
                    {c.status.replace("_", " ")}
                  </Text>
                </View>
              </View>
              <Text style={styles.desc}>{c.description}</Text>
              {role && CAN_RESOLVE.includes(role) && NEXT_STATUS[c.status].length > 0 && (
                <View style={styles.actionRow}>
                  {NEXT_STATUS[c.status].map((s) => (
                    <TouchableOpacity key={s} style={styles.actionBtn} onPress={() => setStatus(c.id, s)}>
                      <Text style={styles.actionBtnText}>Mark {s.replace("_", " ")}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      <NewComplaintModal visible={showNew} onClose={() => setShowNew(false)} onCreated={load} />
    </View>
  );
}

function NewComplaintModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", description: "", isAnonymous: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (form.title.trim().length < 3 || form.description.trim().length < 10)
      return setErr("Title ≥ 3 chars, description ≥ 10 chars");
    setBusy(true);
    try {
      await api("/complaints", { method: "POST", body: JSON.stringify(form) });
      setForm({ title: "", description: "", isAnonymous: false });
      onClose(); onCreated();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Raise a Complaint</Text>
          <TouchableOpacity onPress={onClose}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          <Text style={styles.fieldLabel}>Title</Text>
          <TextInput
            style={styles.input}
            value={form.title}
            onChangeText={(v) => setForm({ ...form, title: v })}
            placeholder="Brief title of your complaint"
            placeholderTextColor="#9CA3AF"
          />
          <Text style={styles.fieldLabel}>Description</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            value={form.description}
            onChangeText={(v) => setForm({ ...form, description: v })}
            placeholder="Describe the issue in detail…"
            placeholderTextColor="#9CA3AF"
            multiline
            numberOfLines={6}
            textAlignVertical="top"
          />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Submit anonymously</Text>
            <Switch
              value={form.isAnonymous}
              onValueChange={(v) => setForm({ ...form, isAnonymous: v })}
              trackColor={{ false: "#E5E7EB", true: "#FF8703" }}
              thumbColor="#fff"
            />
          </View>
          <Text style={styles.switchHint}>Your name will be hidden from reviewers</Text>
          {err && <Text style={styles.errText}>{err}</Text>}
          <TouchableOpacity style={[styles.submitBtn, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy}>
            <Text style={styles.submitBtnText}>{busy ? "Submitting…" : "Submit Complaint"}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  topBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#fff", paddingHorizontal: sc(16), paddingVertical: sc(12),
    borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  topTitle: { fontSize: sc(16), fontWeight: "600", color: "#111827" },
  newBtn: { backgroundColor: "#FF8703", borderRadius: sc(20), paddingHorizontal: sc(16), paddingVertical: sc(7) },
  newBtnText: { color: "#fff", fontWeight: "600", fontSize: sc(13) },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: sc(24) },
  errText: { color: "#DC2626", fontSize: sc(13), textAlign: "center", marginBottom: sc(8) },
  retryBtn: { backgroundColor: "#FF8703", paddingHorizontal: sc(20), paddingVertical: sc(10), borderRadius: sc(20) },
  retryText: { color: "#fff", fontWeight: "600" },
  emptyText: { fontSize: sc(14), color: "#6B7280", textAlign: "center" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F3F4F6",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", marginBottom: sc(10) },
  cardTitle: { fontSize: sc(15), fontWeight: "600", color: "#111827" },
  cardMeta: { fontSize: sc(12), color: "#6B7280", marginTop: 3 },
  statusBadge: { borderRadius: sc(12), paddingHorizontal: sc(10), paddingVertical: sc(4), marginLeft: sc(8) },
  statusText: { fontSize: sc(12), fontWeight: "600", textTransform: "capitalize" },
  desc: { fontSize: sc(13), color: "#374151", lineHeight: sc(20) },
  actionRow: { flexDirection: "row", gap: sc(8), marginTop: sc(12) },
  actionBtn: {
    borderWidth: 1, borderColor: "#FF8703", borderRadius: sc(16),
    paddingHorizontal: sc(12), paddingVertical: sc(6),
  },
  actionBtnText: { fontSize: sc(12), color: "#FF8703", fontWeight: "600", textTransform: "capitalize" },
  modal: { flex: 1, backgroundColor: "#fff" },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: sc(20), borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  modalTitle: { fontSize: sc(18), fontWeight: "600", color: "#111827" },
  modalClose: { fontSize: sc(18), color: "#6B7280", padding: sc(4) },
  modalBody: { padding: sc(20), paddingBottom: sc(40) },
  fieldLabel: { fontSize: sc(13), color: "#374151", fontWeight: "500", marginBottom: sc(6) },
  input: {
    backgroundColor: "#F9FAFB", borderRadius: sc(12), borderWidth: 1,
    borderColor: "#E5E7EB", padding: sc(12), fontSize: sc(14), color: "#111827", marginBottom: sc(16),
  },
  textarea: { minHeight: sc(120) },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: sc(4) },
  switchLabel: { fontSize: sc(14), color: "#111827", fontWeight: "500" },
  switchHint: { fontSize: sc(12), color: "#6B7280", marginBottom: sc(20) },
  submitBtn: {
    backgroundColor: "#FF8703", borderRadius: sc(26), paddingVertical: sc(14),
    alignItems: "center", marginTop: sc(8),
  },
  submitBtnText: { color: "#fff", fontWeight: "600", fontSize: sc(15) },
});
