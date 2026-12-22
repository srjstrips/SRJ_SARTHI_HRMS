import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  View, Text, FlatList, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform,
} from "react-native";
import { api } from "../api/client";
import Sheet from "../components/Sheet";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

const PAGE = 50;
type Room = {
  id: number; name: string | null; isGroup: boolean;
  members: { id: number; name: string }[];
  unreadCount?: number;
  lastMessage: { id: number; message: string | null; createdAt: string; senderId?: number; senderName?: string } | null;
};
type Message = {
  id: number; roomId: number; message: string | null;
  createdAt: string; deleted: boolean;
  sender: { id: number; name: string };
};

export default function ChatScreen() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<{ id: number; name: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [contacts, setContacts] = useState<{ id: number; name: string; designation: string | null }[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [groupName, setGroupName] = useState("");
  const [q, setQ] = useState("");
  const [newBusy, setNewBusy] = useState(false);
  const [newErr, setNewErr] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const activeIdRef = useRef<number | null>(null);
  const meIdRef = useRef<number | null>(null);
  activeIdRef.current = active?.id ?? null;
  meIdRef.current = me?.id ?? null;

  const loadRooms = useCallback(async () => {
    try { setRooms((await api<Room[]>("/chat/rooms")) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }, []);

  const markRead = useCallback((roomId: number) => {
    api(`/chat/rooms/${roomId}/read`, { method: "POST" }).catch(() => {});
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)));
  }, []);

  // No socket on mobile yet: while this screen is on-screen, poll for new messages.
  useFocusEffect(
    useCallback(() => {
      let stop = false;
      const tick = async () => {
        try {
          const id = activeIdRef.current;
          if (id) {
            const hist = await api<Message[]>(`/chat/rooms/${id}/messages`);
            if (stop || activeIdRef.current !== id) return;
            setMessages((prev) => {
              if (hist.length && prev[0]?.id === hist[0].id) return prev;
              if (hist.length < PAGE) return hist;
              const oldest = hist[hist.length - 1].id;
              return [...hist, ...prev.filter((m) => m.id < oldest)];
            });
            if (hist[0] && hist[0].sender.id !== meIdRef.current) markRead(id);
          } else {
            const list = await api<Room[]>("/chat/rooms");
            if (!stop) setRooms(list ?? []);
          }
        } catch { /* keep the last good screen; next tick retries */ }
      };
      const t = setInterval(tick, active ? 4000 : 8000);
      return () => { stop = true; clearInterval(t); };
    }, [active?.id, markRead]),
  );

  async function openNew() {
    setShowNew(true); setPicked([]); setGroupName(""); setQ(""); setNewErr(null);
    try { setContacts((await api<typeof contacts>("/chat/contacts")) ?? []); }
    catch (e) { setNewErr((e as Error).message); }
  }

  async function createChat() {
    if (picked.length === 0) { setNewErr("Pick at least one person"); return; }
    const isGroup = picked.length > 1 || groupName.trim().length > 0;
    if (isGroup && !groupName.trim()) { setNewErr("Give the group a name"); return; }
    setNewBusy(true); setNewErr(null);
    try {
      if (isGroup) await api("/chat/group", { method: "POST", body: JSON.stringify({ name: groupName.trim(), memberIds: picked }) });
      else await api("/chat/dm", { method: "POST", body: JSON.stringify({ userId: picked[0] }) });
      await loadRooms();
      setShowNew(false);
    } catch (e) { setNewErr((e as Error).message); } finally { setNewBusy(false); }
  }

  useEffect(() => {
    (async () => {
      try {
        const [meData, roomsData] = await Promise.all([
          api<{ id: number; name: string }>("/users/me"),
          api<Room[]>("/chat/rooms"),
        ]);
        setMe(meData);
        setRooms(roomsData);
      } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
    })();
  }, []);

  async function openRoom(r: Room) {
    setActive(r); setMessages([]); setHasMore(false);
    try {
      const hist = await api<Message[]>(`/chat/rooms/${r.id}/messages`);
      setMessages(hist);
      setHasMore(hist.length >= PAGE);
      setErr(null);
      markRead(r.id);
    } catch (e) { setErr((e as Error).message); }
  }

  async function loadOlder() {
    if (!active || !hasMore || messages.length === 0) return;
    try {
      const older = await api<Message[]>(`/chat/rooms/${active.id}/messages?cursor=${messages[messages.length - 1].id}`);
      setMessages((prev) => [...prev, ...older.filter((o) => !prev.some((p) => p.id === o.id))]);
      setHasMore(older.length >= PAGE);
    } catch (e) { setErr((e as Error).message); }
  }

  async function send() {
    if (!active || !draft.trim()) return;
    setSending(true);
    try {
      const msg = await api<Message>(`/chat/rooms/${active.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: draft.trim() }),
      });
      setDraft("");
      setErr(null);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]));
    } catch (e) { setErr((e as Error).message); } finally { setSending(false); }
  }

  function roomLabel(r: Room): string {
    if (r.name) return r.name;
    const other = r.members.find((m) => m.id !== me?.id);
    return other?.name ?? "Chat";
  }

  if (active) {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 60}>
        <View style={styles.container}>
          {/* Chat header */}
          <View style={styles.chatHeader}>
            <TouchableOpacity onPress={() => { setActive(null); loadRooms(); }} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back to chats">
              <Text style={styles.backBtnText}>‹</Text>
            </TouchableOpacity>
            <View style={styles.chatHeaderInfo}>
              <View style={styles.chatAvatar}>
                <Text style={styles.chatAvatarText}>{roomLabel(active).charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={styles.chatHeaderName}>{roomLabel(active)}</Text>
            </View>
          </View>

          {/* Messages */}
          <FlatList
            data={messages}
            keyExtractor={(m) => String(m.id)}
            inverted
            onEndReached={loadOlder}
            onEndReachedThreshold={0.4}
            ListFooterComponent={hasMore ? <ActivityIndicator color="#FF8703" style={{ marginVertical: 12 }} /> : null}
            contentContainerStyle={{ padding: sc(12) }}
            renderItem={({ item: m }) => {
              const isMine = m.sender.id === me?.id;
              return (
                <View style={[styles.msgRow, isMine && styles.msgRowMine]}>
                  {!isMine && <Text style={styles.msgSender}>{m.sender.name}</Text>}
                  <View style={[styles.msgBubble, isMine ? styles.msgBubbleMine : styles.msgBubbleOther]}>
                    <Text style={[styles.msgText, isMine && { color: "#fff" }]}>
                      {m.deleted ? <Text style={{ fontStyle: "italic", opacity: 0.6 }}>Message deleted</Text> : m.message}
                    </Text>
                    <Text style={[styles.msgTime, isMine && { color: "rgba(255,255,255,0.7)" }]}>
                      {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            }}
          />

          {err ? <Text style={{ color: "#DC2626", textAlign: "center", paddingVertical: 4 }}>{err}</Text> : null}
          {/* Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.msgInput}
              value={draft}
              onChangeText={setDraft}
              maxLength={4000}
              placeholder="Type a message…"
              placeholderTextColor="#9CA3AF"
              multiline
            />
            <TouchableOpacity style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.5 }]} onPress={send} disabled={!draft.trim() || sending}>
              <Text style={styles.sendBtnText}>➤</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  const shown = contacts.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <View style={styles.container}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: sc(12), paddingBottom: 0 }}>
        <Text style={{ fontSize: sc(16), fontWeight: "700", color: "#111827" }}>Chats</Text>
        <TouchableOpacity onPress={openNew} style={{ backgroundColor: "#FF8703", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 7 }}>
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: sc(13) }}>+ New chat</Text>
        </TouchableOpacity>
      </View>
      {err ? <Text style={{ color: "#DC2626", textAlign: "center", marginTop: 8 }}>{err}</Text> : null}
      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#FF8703" size="large" /></View>
      ) : rooms.length === 0 ? (
        <View style={styles.center}><Text style={styles.emptyText}>No conversations yet</Text></View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={{ padding: sc(12) }}
          renderItem={({ item: r }) => (
            <TouchableOpacity style={styles.roomCard} onPress={() => openRoom(r)}>
              <View style={styles.roomAvatar}>
                <Text style={styles.roomAvatarText}>{roomLabel(r).charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.roomName, !!r.unreadCount && { fontWeight: "800" }]} numberOfLines={1}>{roomLabel(r)}</Text>
                {r.lastMessage?.message && (
                  <Text style={styles.roomPreview} numberOfLines={1}>
                    {r.isGroup && r.lastMessage.senderName ? `${r.lastMessage.senderId === me?.id ? "You" : r.lastMessage.senderName}: ` : ""}{r.lastMessage.message}
                  </Text>
                )}
              </View>
              {!!r.unreadCount && (
                <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center", paddingHorizontal: 6, marginRight: 8 }}>
                  <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>{r.unreadCount > 99 ? "99+" : r.unreadCount}</Text>
                </View>
              )}
              {r.lastMessage?.createdAt && (
                <Text style={styles.roomTime}>
                  {new Date(r.lastMessage.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </Text>
              )}
            </TouchableOpacity>
          )}
        />
      )}

      <Sheet visible={showNew} onClose={() => setShowNew(false)}>
        <View style={{ padding: sc(16) }}>
          <Text style={{ fontSize: sc(17), fontWeight: "700", color: "#111827", marginBottom: 4 }}>New chat</Text>
          <Text style={{ fontSize: sc(12), color: "#6B7280", marginBottom: 10 }}>Pick one person for a direct chat, or several for a group.</Text>
          {(picked.length > 1 || groupName) ? (
            <TextInput value={groupName} onChangeText={setGroupName} placeholder="Group name" placeholderTextColor="#9CA3AF"
              style={{ backgroundColor: "#F9FAFB", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, padding: 10, marginBottom: 8, color: "#111827" }} />
          ) : null}
          <TextInput value={q} onChangeText={setQ} placeholder="Search people…" placeholderTextColor="#9CA3AF"
            style={{ backgroundColor: "#F9FAFB", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, padding: 10, marginBottom: 8, color: "#111827" }} />
          <FlatList
            data={shown}
            keyExtractor={(c) => String(c.id)}
            style={{ maxHeight: sc(280) }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={{ textAlign: "center", color: "#9CA3AF", padding: 16 }}>No people found</Text>}
            renderItem={({ item: c }) => {
              const on = picked.includes(c.id);
              return (
                <TouchableOpacity onPress={() => setPicked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                  style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" }}>
                  <Text style={{ width: 26, fontSize: 18, color: on ? "#FF8703" : "#D1D5DB" }}>{on ? "☑" : "☐"}</Text>
                  <Text style={{ flex: 1, color: "#111827", fontSize: sc(14) }}>{c.name}</Text>
                  {c.designation ? <Text style={{ color: "#6B7280", fontSize: sc(11) }}>{c.designation}</Text> : null}
                </TouchableOpacity>
              );
            }}
          />
          {newErr ? <Text style={{ color: "#DC2626", marginTop: 8 }}>{newErr}</Text> : null}
          <TouchableOpacity onPress={createChat} disabled={newBusy}
            style={{ backgroundColor: "#FF8703", borderRadius: 24, paddingVertical: 12, alignItems: "center", marginTop: 12, opacity: newBusy ? 0.6 : 1 }}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>{newBusy ? "Creating…" : "Start chat"}</Text>
          </TouchableOpacity>
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: sc(14), color: "#6B7280" },
  chatHeader: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#fff",
    paddingHorizontal: sc(12), paddingVertical: sc(10),
    borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  backBtn: { padding: sc(8), marginRight: sc(4) },
  backBtnText: { fontSize: sc(24), color: "#FF8703", fontWeight: "600" },
  chatHeaderInfo: { flexDirection: "row", alignItems: "center", gap: sc(10) },
  chatAvatar: {
    width: sc(36), height: sc(36), borderRadius: sc(18),
    backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center",
  },
  chatAvatarText: { color: "#fff", fontWeight: "700", fontSize: sc(15) },
  chatHeaderName: { fontSize: sc(16), fontWeight: "600", color: "#111827" },
  msgRow: { marginBottom: sc(10), alignItems: "flex-start" },
  msgRowMine: { alignItems: "flex-end" },
  msgSender: { fontSize: sc(11), color: "#6B7280", marginBottom: sc(2), marginLeft: sc(4) },
  msgBubble: { maxWidth: width * 0.72, borderRadius: sc(16), padding: sc(10) },
  msgBubbleMine: { backgroundColor: "#FF8703", borderBottomRightRadius: sc(4) },
  msgBubbleOther: { backgroundColor: "#fff", borderBottomLeftRadius: sc(4), borderWidth: 1, borderColor: "#F3F4F6" },
  msgText: { fontSize: sc(14), color: "#111827", lineHeight: sc(20) },
  msgTime: { fontSize: sc(10), color: "#6B7280", marginTop: sc(2), textAlign: "right" },
  inputRow: {
    flexDirection: "row", alignItems: "flex-end", gap: sc(8),
    backgroundColor: "#fff", padding: sc(10), borderTopWidth: 1, borderTopColor: "#F3F4F6",
  },
  msgInput: {
    flex: 1, backgroundColor: "#F3F4F6", borderRadius: sc(20),
    paddingHorizontal: sc(14), paddingVertical: sc(10),
    fontSize: sc(14), color: "#111827", maxHeight: sc(100),
  },
  sendBtn: {
    width: sc(42), height: sc(42), borderRadius: sc(21),
    backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center",
  },
  sendBtnText: { color: "#fff", fontSize: sc(16) },
  roomCard: {
    flexDirection: "row", alignItems: "center", gap: sc(12),
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(14),
    marginBottom: sc(8), borderWidth: 1, borderColor: "#F3F4F6",
  },
  roomAvatar: {
    width: sc(44), height: sc(44), borderRadius: sc(22),
    backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center",
  },
  roomAvatarText: { color: "#fff", fontWeight: "700", fontSize: sc(18) },
  roomName: { fontSize: sc(15), fontWeight: "600", color: "#111827" },
  roomPreview: { fontSize: sc(13), color: "#6B7280", marginTop: 2 },
  roomTime: { fontSize: sc(11), color: "#9CA3AF" },
});
