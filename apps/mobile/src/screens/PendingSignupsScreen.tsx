import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Modal, Dimensions, Alert,
} from "react-native";
import { api } from "../api/client";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

interface Signup {
  id: number; name: string; username: string; email: string | null;
  role: string; createdAt: string; designation: string | null;
  department?: { id: number; name: string } | null;
  profile?: { contactNumber: string | null } | null;
}

export default function PendingSignupsScreen() {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await api<Signup[]>("/signup/pending");
      setSignups(data ?? []);
    } catch { } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function approve(id: number) {
    setBusy(id);
    try {
      await api(`/signup/${id}/approve`, { method: "POST" });
      setSignups((prev) => prev.filter((s) => s.id !== id));
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  async function confirmReject() {
    if (!rejectId) return;
    setBusy(rejectId);
    try {
      await api(`/signup/${rejectId}/reject`, { method: "POST", body: JSON.stringify({ reason: rejectReason }) });
      setSignups((prev) => prev.filter((s) => s.id !== rejectId));
      setRejectId(null); setRejectReason("");
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.topTitle}>Pending Signups</Text>
          <Text style={styles.topSubtitle}>New employee registration requests</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{signups.length} pending</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#FF8703" size="large" /></View>
      ) : signups.length === 0 ? (
        <View style={styles.center}>
          <Text style={{ fontSize: sc(32) }}>✅</Text>
          <Text style={styles.emptyText}>No pending signups</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {signups.map((s) => (
            <View key={s.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{s.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{s.name}</Text>
                  <Text style={styles.username}>@{s.username}</Text>
                </View>
                <Text style={styles.date}>{new Date(s.createdAt).toLocaleDateString("en-IN")}</Text>
              </View>

              <View style={styles.infoGrid}>
                {s.email && <Text style={styles.info}>✉️ {s.email}</Text>}
                {s.profile?.contactNumber && <Text style={styles.info}>📞 {s.profile.contactNumber}</Text>}
                {s.department?.name && <Text style={styles.info}>🏢 {s.department.name}</Text>}
                {s.designation && <Text style={styles.info}>💼 {s.designation}</Text>}
                <Text style={styles.info}>👤 {s.role}</Text>
              </View>

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.approveBtn, busy === s.id && { opacity: 0.5 }]}
                  onPress={() => approve(s.id)} disabled={busy === s.id}>
                  <Text style={styles.approveBtnText}>✓ Approve</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.rejectBtn, busy === s.id && { opacity: 0.5 }]}
                  onPress={() => { setRejectId(s.id); setRejectReason(""); }}
                  disabled={busy === s.id}>
                  <Text style={styles.rejectBtnText}>✕ Reject</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Reject modal */}
      <Modal visible={rejectId !== null} animationType="slide" transparent onRequestClose={() => setRejectId(null)}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Reject Signup</Text>
            <Text style={styles.modalSub}>Provide a reason for rejection (optional)</Text>
            <TextInput
              style={styles.reasonInput}
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Rejection reason…"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setRejectId(null)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmRejectBtn} onPress={confirmReject}>
                <Text style={styles.confirmRejectText}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  topBar: {
    flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between",
    backgroundColor: "#fff", padding: sc(16), borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  topTitle: { fontSize: sc(17), fontWeight: "700", color: "#111827" },
  topSubtitle: { fontSize: sc(12), color: "#6B7280", marginTop: 2 },
  countBadge: { backgroundColor: "#FEF3C7", borderRadius: sc(20), paddingHorizontal: sc(12), paddingVertical: sc(5) },
  countText: { fontSize: sc(13), color: "#92400E", fontWeight: "600" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: sc(24), gap: sc(10) },
  emptyText: { fontSize: sc(14), color: "#6B7280" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F3F4F6",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: sc(12), marginBottom: sc(12) },
  avatar: {
    width: sc(44), height: sc(44), borderRadius: sc(22),
    backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: sc(18) },
  name: { fontSize: sc(15), fontWeight: "600", color: "#111827" },
  username: { fontSize: sc(12), color: "#6B7280" },
  date: { fontSize: sc(11), color: "#9CA3AF" },
  infoGrid: { gap: sc(4), marginBottom: sc(14) },
  info: { fontSize: sc(13), color: "#374151" },
  actionRow: { flexDirection: "row", gap: sc(10) },
  approveBtn: { flex: 1, backgroundColor: "#DCFCE7", borderRadius: sc(20), paddingVertical: sc(10), alignItems: "center" },
  approveBtnText: { color: "#16A34A", fontWeight: "700", fontSize: sc(14) },
  rejectBtn: { flex: 1, backgroundColor: "#FEE2E2", borderRadius: sc(20), paddingVertical: sc(10), alignItems: "center" },
  rejectBtnText: { color: "#DC2626", fontWeight: "700", fontSize: sc(14) },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#fff", borderTopLeftRadius: sc(24), borderTopRightRadius: sc(24), padding: sc(24), paddingBottom: sc(40) },
  modalTitle: { fontSize: sc(18), fontWeight: "700", color: "#111827", marginBottom: sc(4) },
  modalSub: { fontSize: sc(13), color: "#6B7280", marginBottom: sc(16) },
  reasonInput: {
    backgroundColor: "#F9FAFB", borderRadius: sc(12), borderWidth: 1,
    borderColor: "#E5E7EB", padding: sc(12), fontSize: sc(14), color: "#111827",
    minHeight: sc(80), marginBottom: sc(20),
  },
  modalActions: { flexDirection: "row", gap: sc(12) },
  cancelBtn: { flex: 1, backgroundColor: "#F3F4F6", borderRadius: sc(20), paddingVertical: sc(12), alignItems: "center" },
  cancelBtnText: { color: "#374151", fontWeight: "600", fontSize: sc(14) },
  confirmRejectBtn: { flex: 1, backgroundColor: "#DC2626", borderRadius: sc(20), paddingVertical: sc(12), alignItems: "center" },
  confirmRejectText: { color: "#fff", fontWeight: "700", fontSize: sc(14) },
});
