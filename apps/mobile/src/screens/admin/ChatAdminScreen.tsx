import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { C } from "../../theme";
import { confirmAsk } from "../../components/confirm";

// Mobile twin of web /admin/chat. Settings, storage and clean-up; private message text is never shown.
type Settings = { enabled: boolean; retentionDays: number };
type Overview = { rooms: number; messages: number; files: number; storageBytes: number; lastPurgeAt: string | null };
type RoomRow = { id: number; name: string | null; isGroup: boolean; createdAt: string; members: string[]; messageCount: number; storageBytes: number; lastActivity: string | null };
type AuditRow = { id: number; actorName: string | null; action: string; roomId: number | null; detail: string | null; createdAt: string };

const mb = (n: number) => (n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const ACTIONS: Record<string, string> = {
  settings_changed: "Settings changed", room_wiped: "Room wiped", room_deleted: "Room deleted",
  retention_purge: "Auto clean-up", purge_run_manually: "Clean-up run manually",
};
const RETENTION = [[0, "Forever"], [30, "30 days"], [90, "90 days"], [180, "180 days"], [365, "1 year"]] as const;

export default function ChatAdminScreen() {
  const { user } = useAuth();
  const isSuper = user?.role === "super_admin";
  const [settings, setSettings] = useState<Settings | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rooms, setRooms] = useState<RoomRow[] | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, o, r, a] = await Promise.all([
        api<Settings>("/chat/admin/settings"), api<Overview>("/chat/admin/overview"),
        api<RoomRow[]>("/chat/admin/rooms"), api<AuditRow[]>("/chat/admin/audit"),
      ]);
      setSettings(s); setOverview(o); setRooms(r); setAudit(a);
    } catch (e) { setMsg({ text: (e as Error).message, ok: false }); setRooms((cur) => cur ?? []); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ text: ok, ok: true }); await load(); }
    catch (e) { setMsg({ text: (e as Error).message, ok: false }); }
    finally { setBusy(false); }
  }
  const save = (patch: Partial<Settings>, ok: string) =>
    run(() => api("/chat/admin/settings", { method: "PATCH", body: JSON.stringify(patch) }), ok);

  const label = (r: RoomRow) => r.name ?? `Direct chat: ${r.members.join(" & ")}`;
  const ql = q.toLowerCase();
  const shown = (rooms ?? []).filter((r) => label(r).toLowerCase().includes(ql) || r.members.some((m) => m.toLowerCase().includes(ql)));
  const chatOff = settings?.enabled === false;

  function toggleChat() {
    if (chatOff) save({ enabled: true }, "Chat turned on");
    else confirmAsk("Turn chat off for everyone?", () => save({ enabled: false }, "Chat turned off"));
  }
  function setRetention(d: number) {
    if (d === settings?.retentionDays) return;
    if (d === 0) save({ retentionDays: 0 }, "Retention updated");
    else confirmAsk(`Messages older than ${d} days will be permanently deleted at the next clean-up. Continue?`, () => save({ retentionDays: d }, "Retention updated"));
  }
  function purgeNow() {
    confirmAsk("Delete all messages older than the retention period now?", () =>
      run(async () => {
        const r = await api<{ deleted: number }>("/chat/admin/purge", { method: "POST" });
        setMsg({ text: `${r.deleted} messages deleted`, ok: true });
      }, "Clean-up finished"));
  }

  if (rooms === null) return <View style={s.center}><ActivityIndicator color={C.primary} size="large" /></View>;

  return (
    <ScrollView style={s.page} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <Text style={s.muted}>Settings, storage and clean-up. Message text of private chats is never shown here.</Text>
      {msg && <Text style={{ color: msg.ok ? C.successText : C.dangerText, fontSize: 15 }}>{msg.text}</Text>}

      {overview && (
        <View style={s.grid}>
          {([["Chats", overview.rooms], ["Messages", overview.messages], ["Files", overview.files], ["File storage", mb(overview.storageBytes)]] as const).map(([k, v]) => (
            <View key={k} style={s.stat}><Text style={s.muted}>{k}</Text><Text style={s.statNum}>{String(v)}</Text></View>
          ))}
        </View>
      )}

      <View style={s.card}>
        <Text style={s.h2}>Settings</Text>
        {!isSuper && <Text style={s.muted}>Only the Super Admin can change these.</Text>}
        <Text style={s.name}>Chat is {chatOff ? "OFF" : "ON"}</Text>
        <Text style={s.muted}>When off, nobody can send messages or files. Existing messages stay.</Text>
        <TouchableOpacity style={[chatOff ? s.primary : s.outline, { opacity: !isSuper || busy || !settings ? 0.5 : 1 }]}
          disabled={!isSuper || busy || !settings} onPress={toggleChat}>
          <Text style={chatOff ? s.primaryTxt : s.outlineTxt}>{chatOff ? "Turn chat on" : "Turn chat off"}</Text>
        </TouchableOpacity>

        <Text style={[s.name, { marginTop: 12 }]}>Delete old messages automatically</Text>
        <Text style={s.muted}>Messages and their files older than this are removed every day. Pinned messages are kept. Last clean-up: {when(overview?.lastPurgeAt ?? null)}</Text>
        <View style={s.chips}>
          {RETENTION.map(([d, l]) => {
            const on = (settings?.retentionDays ?? 0) === d;
            return (
              <TouchableOpacity key={d} disabled={!isSuper || busy || !settings} onPress={() => setRetention(d)}
                style={[s.chip, on && s.chipOn, { opacity: !isSuper ? 0.6 : 1 }]} accessibilityState={{ selected: on }}>
                <Text style={[s.chipTxt, on && { color: "#fff" }]}>{l}</Text>
              </TouchableOpacity>
            );
          })}
          {settings && !RETENTION.some(([d]) => d === settings.retentionDays) && (
            <View style={[s.chip, s.chipOn]}><Text style={[s.chipTxt, { color: "#fff" }]}>{settings.retentionDays} days</Text></View>
          )}
        </View>
        {isSuper && (settings?.retentionDays ?? 0) > 0 && (
          <TouchableOpacity style={[s.outline, { opacity: busy ? 0.5 : 1 }]} disabled={busy} onPress={purgeNow}>
            <Text style={s.outlineTxt}>Run clean-up now</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={s.h2}>All chats</Text>
      <TextInput style={s.input} value={q} onChangeText={setQ} placeholder="Search name or member…" placeholderTextColor={C.muted} />
      {shown.length === 0 && <Text style={s.muted}>No chats found</Text>}
      {shown.map((r) => (
        <View key={r.id} style={s.card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[s.name, { flex: 1 }]} numberOfLines={2}>{label(r)}</Text>
            <View style={[s.badge, r.isGroup && { backgroundColor: C.tintStrong }]}><Text style={s.badgeTxt}>{r.isGroup ? "Group" : "Direct"}</Text></View>
          </View>
          <Text style={s.muted} numberOfLines={2}>{r.members.join(", ")}</Text>
          <Text style={s.muted}>{r.messageCount} messages · {mb(r.storageBytes)} · last {when(r.lastActivity)}</Text>
          {isSuper && (
            <View style={s.row}>
              <TouchableOpacity style={[s.outline, { flex: 1, opacity: busy || r.messageCount === 0 ? 0.5 : 1 }]} disabled={busy || r.messageCount === 0}
                onPress={() => confirmAsk(`Delete ALL ${r.messageCount} messages and files in "${label(r)}"? This cannot be undone.`,
                  () => run(() => api(`/chat/admin/rooms/${r.id}/wipe`, { method: "POST" }), "Chat wiped"), "Wipe")}>
                <Text style={s.outlineTxt}>Wipe</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.outline, { flex: 1, borderColor: C.dangerBorder, opacity: busy ? 0.5 : 1 }]} disabled={busy}
                onPress={() => confirmAsk(`Delete the chat "${label(r)}" completely, including members and messages? This cannot be undone.`,
                  () => run(() => api(`/chat/admin/rooms/${r.id}`, { method: "DELETE" }), "Chat deleted"), "Delete")}>
                <Text style={[s.outlineTxt, { color: C.dangerText }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ))}

      <Text style={s.h2}>Audit log</Text>
      {audit.length === 0 && <Text style={s.muted}>Nothing logged yet</Text>}
      {audit.map((a) => (
        <View key={a.id} style={s.card}>
          <Text style={s.name}>{ACTIONS[a.action] ?? a.action}</Text>
          <Text style={s.muted}>{when(a.createdAt)} · {a.actorName ?? "—"}</Text>
          {(a.roomId || a.detail) ? <Text style={s.muted}>{a.roomId ? `Chat #${a.roomId}: ` : ""}{a.detail}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.page },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14, gap: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { width: "48%", backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14 },
  statNum: { fontSize: 22, fontWeight: "700", color: C.ink },
  h2: { fontSize: 18, fontWeight: "700", color: C.ink, marginTop: 4 },
  name: { fontSize: 16, fontWeight: "700", color: C.ink },
  muted: { fontSize: 15, color: C.muted },
  row: { flexDirection: "row", gap: 10, marginTop: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", justifyContent: "center" },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
  chipTxt: { fontSize: 15, fontWeight: "700", color: C.text2 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: C.neutralTint },
  badgeTxt: { fontSize: 13, fontWeight: "700", color: C.text2 },
  primary: { minHeight: 44, borderRadius: 12, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, marginTop: 4 },
  primaryTxt: { color: "#fff", fontSize: 15, fontWeight: "700" },
  outline: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: "#fff", marginTop: 4 },
  outlineTxt: { fontSize: 15, fontWeight: "700", color: C.text2 },
  input: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.inputBorder, backgroundColor: "#fff", paddingHorizontal: 12, fontSize: 15, color: C.ink },
});
