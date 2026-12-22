import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import SelectList from "../components/SelectList";
import ConfirmButton from "../components/ConfirmButton";

type Person = { id: number; name: string };
interface Project {
  id: number; title: string; description: string | null; status: string;
  startDate: string | null; endDate: string | null;
  members: { userId: number; projectRole: string; user: Person }[];
  updates: { id: number; content: string; progress: number | null; createdAt: string; user: Person }[];
  decisions: { id: number; decision: string; createdAt: string; user: Person }[];
}

const STATUSES = ["planning", "in_progress", "on_hold", "completed", "cancelled"];
const label = (s: string) => s.replace("_", " ");
const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN");

export default function ProjectDetailScreen({ route }: any) {
  const id: number = route.params.id;
  const { user } = useAuth();
  const [p, setP] = useState<Project | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"updates" | "decisions" | "members">("updates");
  const [text, setText] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [users, setUsers] = useState<Person[]>([]);
  const [newMember, setNewMember] = useState<number | null>(null);
  const [memberErr, setMemberErr] = useState<string | null>(null);

  async function load() {
    try { setP(await api<Project>(`/projects/${id}`)); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }
  useEffect(() => { load(); }, [id]);
  useEffect(() => {
    api<{ items: Person[] }>("/users").then((d) => setUsers(d.items ?? [])).catch(() => {});
  }, []);

  async function memberAction(method: "POST" | "DELETE", userId: number) {
    setMemberErr(null);
    try {
      await api(method === "POST" ? `/projects/${id}/members` : `/projects/${id}/members/${userId}`, method === "POST" ? { method, body: JSON.stringify({ userId }) } : { method });
      setNewMember(null);
      await load();
    } catch (e) { setMemberErr((e as Error).message); }
  }

  if (err && !p) return <View style={s.center}><Text style={s.err}>{err}</Text></View>;
  if (!p) return <View style={s.center}><ActivityIndicator color="#FF8703" size="large" /></View>;

  const isLead = user?.role === "super_admin" || user?.role === "director" ||
    p.members.some((m) => m.userId === user?.id && m.projectRole === "lead");
  const latest = p.updates.find((u) => u.progress != null)?.progress ?? 0;

  async function post() {
    if (!text.trim()) return;
    let prog: number | undefined;
    if (progress.trim() !== "") {
      prog = Number(progress);
      if (!Number.isInteger(prog) || prog < 0 || prog > 100) { setFormErr("Progress must be 0–100"); return; }
    }
    setBusy(true); setFormErr(null);
    try {
      const path = tab === "decisions" ? "decisions" : "updates";
      const body = tab === "decisions" ? { decision: text.trim() } : { content: text.trim(), progress: prog };
      await api(`/projects/${id}/${path}`, { method: "POST", body: JSON.stringify(body) });
      setText(""); setProgress("");
      await load();
    } catch (e) { setFormErr((e as Error).message); } finally { setBusy(false); }
  }

  async function setStatus(status: string) {
    try { await api(`/projects/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (e) { setFormErr((e as Error).message); }
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.title}>{p.title}</Text>
        {p.description ? <Text style={s.desc}>{p.description}</Text> : null}
        <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, latest)}%` as any }]} /></View>
        <Text style={s.meta}>Progress {latest}% · {label(p.status)}</Text>
        <Text style={s.meta}>
          {p.startDate ? `Start ${fmt(p.startDate)}` : ""}{p.startDate && p.endDate ? " · " : ""}{p.endDate ? `End ${fmt(p.endDate)}` : ""}
        </Text>
        {isLead && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
            {STATUSES.map((st) => (
              <TouchableOpacity key={st} onPress={() => setStatus(st)} style={[s.chip, p.status === st && s.chipOn]}>
                <Text style={[s.chipText, p.status === st && { color: "#fff" }]}>{label(st)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={s.tabs}>
        {(["updates", "decisions", "members"] as const).map((t) => (
          <TouchableOpacity key={t} onPress={() => { setTab(t); setFormErr(null); }} style={[s.tab, tab === t && s.tabOn]}>
            <Text style={[s.tabText, tab === t && { color: "#FF8703" }]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab !== "members" && (
        <View style={s.card}>
          <TextInput style={[s.input, { minHeight: 70, textAlignVertical: "top" }]} multiline value={text} onChangeText={setText}
            placeholder={tab === "updates" ? "Post an update…" : "Record a decision…"} placeholderTextColor="#9CA3AF" />
          {tab === "updates" && (
            <TextInput style={[s.input, { marginTop: 8, width: 140 }]} value={progress} onChangeText={setProgress}
              keyboardType="number-pad" maxLength={3} placeholder="Progress % (opt.)" placeholderTextColor="#9CA3AF" />
          )}
          {formErr ? <Text style={s.err}>{formErr}</Text> : null}
          <TouchableOpacity style={[s.btn, (busy || !text.trim()) && { opacity: 0.5 }]} onPress={post} disabled={busy || !text.trim()}>
            <Text style={s.btnText}>{busy ? "Posting…" : "Post"}</Text>
          </TouchableOpacity>
        </View>
      )}

      {tab === "updates" && (p.updates.length === 0 ? <Text style={s.empty}>No updates yet</Text> : p.updates.map((u) => (
        <View key={u.id} style={s.card}>
          <View style={s.rowBetween}><Text style={s.name}>{u.user?.name}</Text><Text style={s.meta}>{u.progress != null ? `${u.progress}% · ` : ""}{fmt(u.createdAt)}</Text></View>
          <Text style={s.desc}>{u.content}</Text>
        </View>
      )))}

      {tab === "decisions" && (p.decisions.length === 0 ? <Text style={s.empty}>No decisions recorded</Text> : p.decisions.map((d) => (
        <View key={d.id} style={s.card}>
          <Text style={s.desc}>{d.decision}</Text>
          <Text style={s.meta}>By {d.user?.name} · {fmt(d.createdAt)}</Text>
        </View>
      )))}

      {tab === "members" && (
        <View style={s.card}>
          {p.members.map((m) => (
            <View key={m.userId} style={[s.rowBetween, { paddingVertical: 8 }]}>
              <Text style={s.name}>{m.user?.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={s.meta}>{m.projectRole}</Text>
                {isLead && m.projectRole !== "lead" && <ConfirmButton label="Remove" onConfirm={() => memberAction("DELETE", m.userId)} />}
              </View>
            </View>
          ))}
          {isLead && users.length > 0 && (
            <View style={{ marginTop: 12 }}>
              <SelectList label="Add member" placeholder="Select employee" value={newMember} onChange={setNewMember}
                options={users.filter((u) => !p.members.some((m) => m.userId === u.id)).map((u) => ({ id: u.id, label: u.name }))} />
              <TouchableOpacity style={[s.btn, !newMember && { opacity: 0.5 }]} disabled={!newMember} onPress={() => newMember && memberAction("POST", newMember)}>
                <Text style={s.btnText}>Add to project</Text>
              </TouchableOpacity>
            </View>
          )}
          {memberErr ? <Text style={s.err}>{memberErr}</Text> : null}
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#F3F4F6" },
  title: { fontSize: 18, fontWeight: "700", color: "#111827" },
  desc: { fontSize: 14, color: "#4B5563", marginTop: 6, lineHeight: 20 },
  meta: { fontSize: 12, color: "#6B7280", marginTop: 4 },
  name: { fontSize: 14, fontWeight: "600", color: "#111827" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  track: { height: 6, backgroundColor: "#F3F4F6", borderRadius: 3, overflow: "hidden", marginTop: 12 },
  fill: { height: "100%", backgroundColor: "#FF8703" },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: "#F3F4F6", marginRight: 8 },
  chipOn: { backgroundColor: "#FF8703" },
  chipText: { fontSize: 12, fontWeight: "600", color: "#374151", textTransform: "capitalize" },
  tabs: { flexDirection: "row", marginBottom: 12, borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  tab: { paddingVertical: 10, paddingHorizontal: 14 },
  tabOn: { borderBottomWidth: 2, borderBottomColor: "#FF8703" },
  tabText: { fontSize: 14, fontWeight: "600", color: "#6B7280", textTransform: "capitalize" },
  input: { backgroundColor: "#F9FAFB", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, fontSize: 14, color: "#111827" },
  btn: { backgroundColor: "#FF8703", borderRadius: 20, paddingVertical: 10, alignItems: "center", marginTop: 10 },
  btnText: { color: "#fff", fontWeight: "600" },
  err: { color: "#DC2626", fontSize: 13, marginTop: 8 },
  empty: { textAlign: "center", color: "#6B7280", padding: 30 },
});
