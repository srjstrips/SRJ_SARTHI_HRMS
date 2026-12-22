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
const EMOJIS = ["👍", "❤️", "😂", "😮", "🙏"];
const EDIT_MS = 10 * 60 * 1000;
type Peer = { id: number; online: boolean; lastSeenAt: string | null };
type Room = {
  id: number; name: string | null; isGroup: boolean;
  members: { id: number; name: string }[];
  unreadCount?: number; isMuted?: boolean; peer?: Peer | null;
  lastMessage: { id: number; message: string | null; createdAt: string; senderId?: number; senderName?: string } | null;
};
type Message = {
  id: number; roomId: number; message: string | null;
  createdAt: string; deleted: boolean;
  isEdited?: boolean; isPinned?: boolean; starred?: boolean; attachmentPath?: string | null;
  reactions?: { emoji: string; userId: number }[];
  replyTo?: { id: number; message: string | null; deleted: boolean; sender: { id: number; name: string } } | null;
  sender: { id: number; name: string };
};

function lastSeenText(p?: Peer | null): string {
  if (!p) return "";
  if (p.online) return "online";
  if (!p.lastSeenAt) return "";
  const d = new Date(p.lastSeenAt), t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
  const time = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === t.toDateString()) return `last seen today at ${time}`;
  if (d.toDateString() === y.toDateString()) return `last seen yesterday at ${time}`;
  return `last seen ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
}
const sigOf = (list: Message[]) => list.map((m) => `${m.id}:${m.isEdited ? 1 : 0}:${m.deleted ? 1 : 0}:${m.isPinned ? 1 : 0}:${m.starred ? 1 : 0}:${(m.reactions ?? []).map((r) => r.emoji + r.userId).join("")}`).join("|");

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
  const [pinned, setPinned] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [menuMsg, setMenuMsg] = useState<Message | null>(null);
  const [showStarred, setShowStarred] = useState(false);
  const [starredItems, setStarredItems] = useState<{ id: number; message: string | null; createdAt: string; roomId: number; sender: { id: number; name: string } }[] | null>(null);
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
            const [hist, pins, roomsNow] = await Promise.all([
              api<Message[]>(`/chat/rooms/${id}/messages`),
              api<Message[]>(`/chat/rooms/${id}/pinned`).catch(() => [] as Message[]),
              api<Room[]>("/chat/rooms").catch(() => null),
            ]);
            if (stop || activeIdRef.current !== id) return;
            // Replace the newest page when anything changed (new, edited, deleted, reactions, pin, star).
            setMessages((prev) => {
              const oldest = hist.length >= PAGE ? hist[hist.length - 1].id : 0;
              const head = prev.filter((m) => m.id >= oldest || !oldest).slice(0, hist.length);
              if (sigOf(head) === sigOf(hist)) return prev;
              return hist.length < PAGE ? hist : [...hist, ...prev.filter((m) => m.id < oldest)];
            });
            setPinned(pins[0] ?? null);
            if (roomsNow) {
              const cur = roomsNow.find((r) => r.id === id);
              if (cur) setActive((a) => (a && a.id === id ? { ...a, peer: cur.peer, isMuted: cur.isMuted } : a));
            }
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
    setActive(r); setMessages([]); setHasMore(false); setPinned(null); setReplyTo(null); setEditing(null); setMenuMsg(null); setDraft("");
    try {
      const [hist, pins] = await Promise.all([
        api<Message[]>(`/chat/rooms/${r.id}/messages`),
        api<Message[]>(`/chat/rooms/${r.id}/pinned`).catch(() => [] as Message[]),
      ]);
      setMessages(hist);
      setPinned(pins[0] ?? null);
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
    const text = draft.trim();
    if (!active || !text) return;
    setSending(true);
    try {
      if (editing) {
        const msg = await api<Message>(`/chat/messages/${editing.id}`, { method: "PATCH", body: JSON.stringify({ message: text }) });
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...msg } : m)));
        setEditing(null);
      } else {
        const msg = await api<Message>(`/chat/rooms/${active.id}/messages`, {
          method: "POST",
          body: JSON.stringify({ message: text, ...(replyTo ? { replyToId: replyTo.id } : {}) }),
        });
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]));
        setReplyTo(null);
      }
      setDraft("");
      setErr(null);
    } catch (e) { setErr((e as Error).message); } finally { setSending(false); }
  }

  // ── message actions (bottom sheet) ──
  const canEdit = (m: Message) => m.sender.id === me?.id && !m.deleted && !m.attachmentPath && Date.now() - new Date(m.createdAt).getTime() < EDIT_MS;
  async function act(fn: () => Promise<void>) {
    setMenuMsg(null);
    try { await fn(); setErr(null); } catch (e) { setErr((e as Error).message); }
  }
  const replaceMsg = (m: Message) => setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...m, starred: x.starred } : x)));
  const doReact = (m: Message, emoji: string) => act(async () => {
    const res = await api<{ message: Message }>(`/chat/messages/${m.id}/react`, { method: "POST", body: JSON.stringify({ emoji }) });
    setMessages((prev) => prev.map((x) => (x.id === m.id ? res.message : x)));
  });
  const doStar = (m: Message) => act(async () => {
    await api(`/chat/messages/${m.id}/star`, { method: "POST", body: JSON.stringify({ starred: !m.starred }) });
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, starred: !m.starred } : x)));
  });
  const doPin = (m: Message) => act(async () => {
    const res = await api<Message>(`/chat/messages/${m.id}/pin`, { method: "POST", body: JSON.stringify({ pinned: !m.isPinned }) });
    setMessages((prev) => prev.map((x) => (x.id === res.id ? { ...res, starred: x.starred } : res.isPinned ? { ...x, isPinned: false } : x)));
    setPinned(res.isPinned ? res : null);
  });
  const doDelete = (m: Message, mode: "me" | "everyone") => act(async () => {
    await api(`/chat/messages/${m.id}?mode=${mode}`, { method: "DELETE" });
    if (mode === "me") setMessages((prev) => prev.filter((x) => x.id !== m.id));
    else replaceMsg({ ...m, deleted: true, message: null, isPinned: false });
    if (pinned?.id === m.id) setPinned(null);
  });
  async function toggleMute() {
    if (!active) return;
    const next = !active.isMuted;
    try {
      await api(`/chat/rooms/${active.id}/preferences`, { method: "POST", body: JSON.stringify({ isMuted: next }) });
      setActive({ ...active, isMuted: next });
      setRooms((rs) => rs.map((r) => (r.id === active.id ? { ...r, isMuted: next } : r)));
    } catch (e) { setErr((e as Error).message); }
  }
  async function openStarred() {
    setShowStarred(true); setStarredItems(null);
    try { setStarredItems((await api<NonNullable<typeof starredItems>>("/chat/starred")) ?? []); }
    catch (e) { setErr((e as Error).message); setStarredItems([]); }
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
              <View style={{ flex: 1 }}>
                <Text style={styles.chatHeaderName} numberOfLines={1}>{roomLabel(active)}</Text>
                {!active.isGroup && !!lastSeenText(active.peer) && (
                  <Text style={{ fontSize: 12, color: active.peer?.online ? "#16A34A" : "#6B7280" }}>{lastSeenText(active.peer)}</Text>
                )}
              </View>
            </View>
            <TouchableOpacity onPress={toggleMute} style={{ padding: 10 }} accessibilityRole="button" accessibilityLabel={active.isMuted ? "Unmute chat" : "Mute chat"}>
              <Text style={{ fontSize: 20 }}>{active.isMuted ? "🔕" : "🔔"}</Text>
            </TouchableOpacity>
          </View>
          {pinned && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#FFF4E6", borderBottomWidth: 1, borderBottomColor: "#F0E6D8" }}>
              <Text>📌</Text>
              <Text style={{ flex: 1, fontSize: 14, color: "#1F2933" }} numberOfLines={1}><Text style={{ fontWeight: "700" }}>{pinned.sender.name}: </Text>{pinned.message}</Text>
              <TouchableOpacity onPress={() => doPin(pinned)} style={{ padding: 6 }} accessibilityLabel="Unpin message"><Text style={{ color: "#6B7280" }}>✕</Text></TouchableOpacity>
            </View>
          )}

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
              const grouped = new Map<string, { n: number; mine: boolean }>();
              for (const r of m.reactions ?? []) {
                const c = grouped.get(r.emoji) ?? { n: 0, mine: false };
                c.n++; if (r.userId === me?.id) c.mine = true;
                grouped.set(r.emoji, c);
              }
              const fg = isMine ? "#fff" : "#111827";
              return (
                <View style={[styles.msgRow, isMine && styles.msgRowMine]}>
                  {!isMine && active.isGroup && <Text style={styles.msgSender}>{m.sender.name}</Text>}
                  <TouchableOpacity activeOpacity={0.85} onPress={() => setMenuMsg(m)} onLongPress={() => setMenuMsg(m)} accessibilityRole="button" accessibilityLabel="Message options">
                    <View style={[styles.msgBubble, isMine ? styles.msgBubbleMine : styles.msgBubbleOther]}>
                      {m.replyTo && !m.deleted && (
                        <View style={{ borderLeftWidth: 4, borderLeftColor: isMine ? "rgba(255,255,255,0.7)" : "#FF8703", backgroundColor: isMine ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.05)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 }}>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: fg }}>{m.replyTo.sender.name}</Text>
                          <Text style={{ fontSize: 13, color: fg, opacity: 0.8 }} numberOfLines={2}>{m.replyTo.deleted ? "This message was deleted" : m.replyTo.message}</Text>
                        </View>
                      )}
                      <Text style={[styles.msgText, isMine && { color: "#fff" }]}>
                        {m.deleted ? <Text style={{ fontStyle: "italic", opacity: 0.7 }}>This message was deleted</Text> : m.message}
                      </Text>
                      {grouped.size > 0 && (
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                          {[...grouped.entries()].map(([emoji, c]) => (
                            <TouchableOpacity key={emoji} onPress={() => doReact(m, emoji)} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.mine ? "#FF8703" : "#E5E7EB", backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 2 }}>
                              <Text style={{ fontSize: 14, color: "#111827" }}>{emoji} {c.n}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                      <Text style={[styles.msgTime, isMine && { color: "rgba(255,255,255,0.8)" }]}>
                        {m.isPinned ? "📌 " : ""}{m.starred ? "★ " : ""}{m.isEdited && !m.deleted ? "edited · " : ""}{new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              );
            }}
          />

          {err ? <Text style={{ color: "#DC2626", textAlign: "center", paddingVertical: 4 }}>{err}</Text> : null}
          {(replyTo || editing) && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#F3F4F6" }}>
              <View style={{ flex: 1, borderLeftWidth: 4, borderLeftColor: "#FF8703", paddingLeft: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#111827" }}>{editing ? "Editing message" : `Replying to ${replyTo!.sender.name}`}</Text>
                <Text style={{ fontSize: 13, color: "#6B7280" }} numberOfLines={1}>{(editing ?? replyTo)!.message}</Text>
              </View>
              <TouchableOpacity onPress={() => { setReplyTo(null); setEditing(null); setDraft(""); }} style={{ padding: 8 }} accessibilityLabel="Cancel"><Text style={{ color: "#6B7280", fontSize: 16 }}>✕</Text></TouchableOpacity>
            </View>
          )}
          <Sheet visible={!!menuMsg} onClose={() => setMenuMsg(null)}>
            {menuMsg && (
              <View style={{ padding: 16, paddingBottom: 28 }}>
                {!menuMsg.deleted && (
                  <View style={{ flexDirection: "row", justifyContent: "space-around", marginBottom: 8 }}>
                    {EMOJIS.map((e) => (
                      <TouchableOpacity key={e} onPress={() => doReact(menuMsg, e)} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" }} accessibilityLabel={`React ${e}`}>
                        <Text style={{ fontSize: 26 }}>{e}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {([
                  !menuMsg.deleted && { label: "↩  Reply", run: () => { setEditing(null); setReplyTo(menuMsg); setMenuMsg(null); } },
                  !menuMsg.deleted && Platform.OS === "web" && !!menuMsg.message && { label: "⧉  Copy", run: () => { (navigator as any).clipboard?.writeText(menuMsg.message ?? ""); setMenuMsg(null); } },
                  !menuMsg.deleted && { label: menuMsg.starred ? "☆  Unstar" : "★  Star", run: () => doStar(menuMsg) },
                  !menuMsg.deleted && { label: menuMsg.isPinned ? "📌  Unpin" : "📌  Pin", run: () => doPin(menuMsg) },
                  canEdit(menuMsg) && { label: "✎  Edit", run: () => { setReplyTo(null); setEditing(menuMsg); setDraft(menuMsg.message ?? ""); setMenuMsg(null); } },
                  { label: "🗑  Delete for me", run: () => doDelete(menuMsg, "me") },
                  menuMsg.sender.id === me?.id && !menuMsg.deleted && { label: "🗑  Delete for everyone", danger: true, run: () => doDelete(menuMsg, "everyone") },
                ].filter(Boolean) as { label: string; danger?: boolean; run: () => void }[]).map((it) => (
                  <TouchableOpacity key={it.label} onPress={it.run} style={{ minHeight: 52, justifyContent: "center", paddingHorizontal: 8 }} accessibilityRole="button">
                    <Text style={{ fontSize: 17, color: it.danger ? "#DC2626" : "#111827" }}>{it.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </Sheet>
          {/* Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.msgInput}
              value={draft}
              onChangeText={setDraft}
              maxLength={4000}
              placeholder={editing ? "Edit message…" : "Type a message…"}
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
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity onPress={openStarred} style={{ borderRadius: 20, borderWidth: 1, borderColor: "#FF8703", paddingHorizontal: 14, paddingVertical: 7 }} accessibilityRole="button" accessibilityLabel="Starred messages">
            <Text style={{ color: "#FF8703", fontWeight: "700", fontSize: sc(13) }}>★ Starred</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={openNew} style={{ backgroundColor: "#FF8703", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 7 }}>
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: sc(13) }}>+ New chat</Text>
          </TouchableOpacity>
        </View>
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
                <Text style={[styles.roomName, !!r.unreadCount && { fontWeight: "800" }]} numberOfLines={1}>{r.peer?.online ? "🟢 " : ""}{roomLabel(r)}{r.isMuted ? " 🔕" : ""}</Text>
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

      <Sheet visible={showStarred} onClose={() => setShowStarred(false)}>
        <View style={{ padding: 16, paddingBottom: 28, maxHeight: 520 }}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: "#111827", marginBottom: 8 }}>Starred messages</Text>
          {starredItems === null ? (
            <ActivityIndicator color="#FF8703" style={{ marginVertical: 20 }} />
          ) : starredItems.length === 0 ? (
            <Text style={{ fontSize: 15, color: "#6B7280", paddingVertical: 12 }}>No starred messages yet. Tap a message and choose Star.</Text>
          ) : (
            <FlatList
              data={starredItems}
              keyExtractor={(m) => String(m.id)}
              renderItem={({ item: m }) => {
                const r = rooms.find((x) => x.id === m.roomId);
                return (
                  <TouchableOpacity
                    style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: "#F1F5F9" }}
                    onPress={() => { setShowStarred(false); if (r) openRoom(r); }}
                  >
                    <Text style={{ fontSize: 12, color: "#6B7280" }}>{r ? roomLabel(r) : "Chat"} · {m.sender.name}</Text>
                    <Text style={{ fontSize: 16, color: "#111827" }}>{m.message}</Text>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </Sheet>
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
