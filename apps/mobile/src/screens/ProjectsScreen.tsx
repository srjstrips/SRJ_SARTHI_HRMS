import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Modal, Dimensions,
} from "react-native";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import Sheet from "../components/Sheet";
import DateField from "../components/DateField";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

interface Project {
  id: number; title: string; description: string | null; status: string;
  startDate: string | null; endDate: string | null;
  members: { userId: number; projectRole: string; user: { id: number; name: string } }[];
  _count?: { updates: number };
}

const STATUS_COLOR: Record<string, string> = {
  planning: "#57534E", in_progress: "#15803D", completed: "#2563eb", on_hold: "#92400E", cancelled: "#B91C1C",
};
const STATUS_BG: Record<string, string> = {
  planning: "#F5F5F4", in_progress: "#DCFCE7", completed: "#DBEAFE", on_hold: "#FEF3C7", cancelled: "#FEE2E2",
};

export default function ProjectsScreen({ navigation }: any) {
  const { user } = useAuth();
  const canCreate = ["super_admin", "director", "hr", "hod"].includes(user?.role ?? ""); // employees join projects, they do not create them
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await api<Project[]>("/projects");
      setProjects(data ?? []);
      setErr(null);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    const unsub = navigation.addListener("focus", load);
    return unsub;
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Projects</Text>
        {canCreate && (
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowAdd(true)}>
            <Text style={styles.addBtnText}>+ New</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#C2410C" size="large" /></View>
      ) : projects.length === 0 ? (
        <View style={styles.center}><Text style={err ? styles.errText : styles.emptyText}>{err ?? "No projects yet"}</Text></View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {projects.map((p) => (
            <TouchableOpacity key={p.id} style={styles.card} onPress={() => navigation.navigate("ProjectDetail", { id: p.id })}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle} numberOfLines={1}>{p.title}</Text>
                <View style={[styles.statusBadge, { backgroundColor: STATUS_BG[p.status] ?? "#F5F5F4" }]}>
                  <Text style={[styles.statusText, { color: STATUS_COLOR[p.status] ?? "#57534E" }]}>
                    {p.status.replace("_", " ")}
                  </Text>
                </View>
              </View>
              {p.description ? <Text style={styles.desc} numberOfLines={2}>{p.description}</Text> : null}

              <View style={styles.metaRow}>
                <Text style={styles.meta}>👤 {p.members.find((m) => m.projectRole === "lead")?.user.name ?? "—"}</Text>
                <Text style={styles.meta}>👥 {p.members.length} members</Text>
                {p._count?.updates ? <Text style={styles.meta}>📝 {p._count.updates} updates</Text> : null}
                {p.endDate && <Text style={styles.meta}>📅 {new Date(p.endDate).toLocaleDateString("en-IN")}</Text>}
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <NewProjectModal visible={showAdd} onClose={() => setShowAdd(false)} onCreated={() => { setShowAdd(false); load(); }} />
    </View>
  );
}

function NewProjectModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", description: "", startDate: "", endDate: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!form.title.trim()) return setErr("Project name required");
    setBusy(true); setErr(null);
    try {
      await api("/projects", { method: "POST", body: JSON.stringify(form) });
      setForm({ title: "", description: "", startDate: "", endDate: "" });
      onCreated();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>New Project</Text>
          <TouchableOpacity onPress={onClose}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          {[
            { label: "Project Title *", key: "title" },
            { label: "Description", key: "description" },
            { label: "Start Date", key: "startDate" },
            { label: "End Date", key: "endDate" },
          ].map(({ label, key }) => (
            <View key={key}>
              <Text style={styles.fieldLabel}>{label}</Text>
              {key === "startDate" || key === "endDate" ? (
                <DateField value={(form as any)[key]} onChange={(v) => setForm((f) => ({ ...f, [key]: v }))} clearable placeholder={label} />
              ) : (
              <TextInput
                style={[styles.input, key === "description" && { minHeight: sc(80), textAlignVertical: "top" }]}
                value={(form as any)[key]}
                onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
                placeholder={label}
                placeholderTextColor="#57534E"
                multiline={key === "description"}
              />
              )}
            </View>
          ))}
          {err && <Text style={styles.errText}>{err}</Text>}
          <TouchableOpacity style={[styles.submitBtn, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy}>
            <Text style={styles.submitBtnText}>{busy ? "Creating…" : "Create Project"}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  topBar: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: "#fff", padding: sc(16), borderBottomWidth: 1, borderBottomColor: "#F5F5F4",
  },
  topTitle: { fontSize: sc(16), fontWeight: "700", color: "#1C1917" },
  addBtn: { backgroundColor: "#C2410C", borderRadius: sc(20), paddingHorizontal: sc(16), paddingVertical: sc(7) },
  addBtnText: { color: "#fff", fontWeight: "700", fontSize: sc(13) },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: sc(14), color: "#57534E" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F5F5F4",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: sc(6) },
  cardTitle: { fontSize: sc(15), fontWeight: "700", color: "#1C1917", flex: 1, marginRight: sc(8) },
  statusBadge: { borderRadius: sc(12), paddingHorizontal: sc(10), paddingVertical: sc(3) },
  statusText: { fontSize: sc(12), fontWeight: "700", textTransform: "capitalize" },
  desc: { fontSize: sc(13), color: "#57534E", lineHeight: sc(19), marginBottom: sc(10) },
  progressRow: { flexDirection: "row", alignItems: "center", gap: sc(8), marginBottom: sc(10) },
  progressTrack: { flex: 1, height: sc(6), backgroundColor: "#F5F5F4", borderRadius: sc(3), overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: "#C2410C", borderRadius: sc(3) },
  progressText: { fontSize: sc(12), color: "#57534E", fontWeight: "700", width: sc(32) },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: sc(10) },
  meta: { fontSize: sc(12), color: "#57534E" },
  modal: { flex: 1, backgroundColor: "#fff" },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: sc(20), borderBottomWidth: 1, borderBottomColor: "#F5F5F4",
  },
  modalTitle: { fontSize: sc(18), fontWeight: "700", color: "#1C1917" },
  modalClose: { fontSize: sc(18), color: "#57534E", padding: sc(4) },
  modalBody: { padding: sc(20), paddingBottom: sc(40) },
  fieldLabel: { fontSize: sc(13), color: "#44403C", fontWeight: "700", marginBottom: sc(6) },
  input: {
    backgroundColor: "#FBF8F3", borderRadius: sc(12), borderWidth: 1,
    borderColor: "#E7E1D8", padding: sc(12), fontSize: sc(14), color: "#1C1917", marginBottom: sc(14),
  },
  errText: { color: "#B91C1C", fontSize: sc(13), marginBottom: sc(8) },
  submitBtn: { backgroundColor: "#C2410C", borderRadius: sc(26), paddingVertical: sc(14), alignItems: "center", marginTop: sc(8) },
  submitBtnText: { color: "#fff", fontWeight: "700", fontSize: sc(15) },
});
