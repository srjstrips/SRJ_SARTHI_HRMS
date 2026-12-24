import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator, Dimensions, TouchableOpacity,
} from "react-native";
import { api } from "../api/client";
import { pickFile, fileForm } from "../api/files";
import { useAuth } from "../auth/AuthContext";

const CAN_IMPORT = ["super_admin", "hr", "director"];
const XLS_TYPES = ["application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

interface TrainingFeedback {
  id: number; trainingName: string; trainerName: string | null; submittedBy: string | null;
  department: string | null; rating: number | null; comments: string | null;
  date: string | null; createdAt: string; source: string;
}

function Stars({ rating }: { rating: number | null }) {
  if (rating == null) return null;
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Text key={s} style={{ fontSize: sc(14), color: s <= rating ? "#F59E0B" : "#D1D5DB" }}>★</Text>
      ))}
    </View>
  );
}

export default function TrainingScreen() {
  const [feedbacks, setFeedbacks] = useState<TrainingFeedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const { user } = useAuth();
  const [importBusy, setImportBusy] = useState(false);
  const [importMsg, setImportMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // Same as web /training "Import Excel".
  async function importExcel() {
    setImportMsg(null);
    try {
      const f = await pickFile(XLS_TYPES);
      if (!f) return;
      setImportBusy(true);
      const r = await api<{ count?: number }>("/training/import", { method: "POST", body: fileForm(f) });
      setImportMsg({ text: r?.count != null ? `${r.count} records imported` : "Import finished", ok: true });
      await load();
    } catch (e) { setImportMsg({ text: (e as Error).message, ok: false }); } finally { setImportBusy(false); }
  }

  async function load() {
    setLoading(true); setErr(null);
    try {
      const data = await api<TrainingFeedback[]>("/training");
      setFeedbacks(data ?? []);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  if (loading) return <View style={styles.center}><ActivityIndicator color="#C2410C" size="large" /></View>;
  if (err) return <View style={styles.center}><Text style={styles.errText}>{err}</Text></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }} showsVerticalScrollIndicator={false}>
      {user && CAN_IMPORT.includes(user.role) && (
        <View style={{ marginBottom: 12 }}>
          <TouchableOpacity onPress={importExcel} disabled={importBusy} accessibilityRole="button"
            style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: "#E7E1D8", backgroundColor: "#fff", alignItems: "center", justifyContent: "center", opacity: importBusy ? 0.6 : 1 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#44403C" }}>{importBusy ? "Importing…" : "Import Excel"}</Text>
          </TouchableOpacity>
          {importMsg && <Text style={{ marginTop: 6, fontSize: 15, color: importMsg.ok ? "#166534" : "#991B1B" }}>{importMsg.text}</Text>}
        </View>
      )}
      {feedbacks.length === 0 ? (
        <View style={styles.center}><Text style={styles.emptyText}>No training records yet</Text></View>
      ) : feedbacks.map((f) => (
        <View key={f.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.trainingTitle}>{f.trainingName}</Text>
              <Text style={styles.empName}>{[f.submittedBy, f.department, f.trainerName ? `Trainer: ${f.trainerName}` : null].filter(Boolean).join(" · ") || "—"}</Text>
            </View>
            <Stars rating={f.rating} />
          </View>
          {f.comments ? <Text style={styles.feedbackText}>{f.comments}</Text> : null}
          <View style={styles.metaRow}>
            <Text style={styles.meta}>📅 {new Date(f.date ?? f.createdAt).toLocaleDateString("en-IN")}</Text>
            {f.source && <Text style={styles.meta}>📌 {f.source}</Text>}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: sc(24) },
  emptyText: { fontSize: sc(14), color: "#57534E" },
  errText: { fontSize: sc(14), color: "#B91C1C", textAlign: "center" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F5F5F4",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: sc(8) },
  trainingTitle: { fontSize: sc(15), fontWeight: "700", color: "#1C1917", flex: 1, marginRight: sc(8) },
  empName: { fontSize: sc(12), color: "#57534E", marginTop: 2 },
  feedbackText: { fontSize: sc(13), color: "#44403C", lineHeight: sc(19), marginBottom: sc(10) },
  metaRow: { flexDirection: "row", gap: sc(12) },
  meta: { fontSize: sc(12), color: "#57534E" },
});
