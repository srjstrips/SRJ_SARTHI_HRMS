import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  View, Text, FlatList, Image, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, apiFile } from "../api/client";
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
  members: { id: number; name: string; isAdmin?: boolean }[];
  isAdmin?: boolean;
  unreadCount?: number; isMuted?: boolean; peer?: Peer | null;
  lastMessage: { id: number; message: string | null; createdAt: string; senderId?: number; senderName?: string } | null;
};
type Message = {
  id: number; roomId: number; message: string | null;
  createdAt: string; deleted: boolean;
  isEdited?: boolean; isPinned?: boolean; starred?: boolean; attachmentPath?: string | null; isSystem?: boolean;
  messageType?: string; attachmentName?: string | null; attachmentSize?: number | null; mimeType?: string | null;
  mentions?: { mentionedId: number }[];
  reactions?: { emoji: string; userId: number }[];
  replyTo?: { id: number; message: string | null; deleted: boolean; sender: { id: number; name: string } } | null;
  sender: { id: number; name: string };
};

const MAX_FILE = 25 * 1024 * 1024;
const sizeText = (n?: number | null) => (!n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const previewOf = (m: { message: string | null; attachmentName?: string | null }) => m.message ?? (m.attachmentName ? `📎 ${m.attachmentName}` : "");

/** File in a chat bubble: image preview (web) + tap-to-download chip (web). */
function Attachment({ m, mine, onError }: { m: Message; mine: boolean; onError: (s: string) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const isImg = m.messageType === "image" && /^image\/(png|jpe?g|gif|webp)$/.test(m.mimeType ?? "");
  useEffect(() => {
    if (!isImg || Platform.OS !== "web") return;
    let url: string | null = null, dead = false;
    apiFile(`/chat/messages/${m.id}/file`).then((r) => (r.ok ? r.blob() : null)).then((b) => {
      if (b && !dead) { url = URL.createObjectURL(b); setSrc(url); }
    }).catch(() => {});
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [m.id, isImg]);
  async function download() {
    if (Platform.OS !== "web") { onError("File download is available in the web app for now."); return; }
    try {
      const r = await apiFile(`/chat/messages/${m.id}/file?download=1`);
      if (!r.ok) throw new Error("File not available");
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a"); a.href = url; a.download = m.attachmentName ?? "file"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { onError((e as Error).message); }
  }
  const fg = mine ? "#fff" : "#1C1917";
  return (
    <View style={{ marginBottom: 6 }}>
      {isImg && (src ? <Image source={{ uri: src }} style={{ width: 220, height: 160, borderRadius: 8 }} resizeMode="cover" /> : <View style={{ width: 220, height: 120, borderRadius: 8, backgroundColor: "rgba(0,0,0,0.08)" }} />)}
      <TouchableOpacity onPress={download} accessibilityRole="button" accessibilityLabel={`Download ${m.attachmentName ?? "file"}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: isImg ? 6 : 0, paddingHorizontal: 10, minHeight: 48, borderRadius: 8, backgroundColor: mine ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.05)" }}>
        <Ionicons name="attach-outline" size={18} color={fg} />
        <Text style={{ flexShrink: 1, color: fg, fontSize: 17 }} numberOfLines={1}>{m.attachmentName ?? "file"}</Text>
        <Text style={{ color: fg, opacity: 0.7, fontSize: 17 }}>{sizeText(m.attachmentSize)} ⬇</Text>
      </TouchableOpacity>
    </View>
  );
}

function mentionParts(text: string, names: string[]) {
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return text.split(new RegExp(`(@(?:${esc}))`, "g")).map((p, i) => (i % 2 ? <Text key={i} style={{ fontWeight: "700", backgroundColor: "rgba(255,214,0,0.45)", color: "#1C1917" }}>{p}</Text> : p));
}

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
  const [showInfo, setShowInfo] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirm, setConfirm] = useState<"clear" | "leave" | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [mentionQ, setMentionQ] = useState<string | null>(null);
  const mentionIds = useRef<Map<string, number>>(new Map());
  const [uploading, setUploading] = useState(false);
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
              if (!cur) { setActive(null); setShowInfo(false); setErr("You are no longer in this group"); return; }
              setActive((a) => (a && a.id === id ? { ...a, peer: cur.peer, isMuted: cur.isMuted, members: cur.members, isAdmin: cur.isAdmin, name: cur.name } : a));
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
          body: JSON.stringify({ message: text, mentionedUserIds: mentionedFor(text), ...(replyTo ? { replyToId: replyTo.id } : {}) }),
        });
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]));
        setReplyTo(null);
        mentionIds.current.clear(); setMentionQ(null);
      }
      setDraft("");
      setErr(null);
    } catch (e) { setErr((e as Error).message); } finally { setSending(false); }
  }

  const mentionedFor = (text: string) => [...mentionIds.current.entries()].filter(([tag]) => text.includes(tag)).map(([, id]) => id);
  function onDraft(v: string) {
    setDraft(v);
    const mm = /(^|\s)@([^\s@]*)$/.exec(v);
    setMentionQ(active?.isGroup && !editing && mm ? mm[2].toLowerCase() : null);
  }
  function pickMention(name: string, id: number) {
    const m = /(^|\s)@([^\s@]*)$/.exec(draft);
    if (!m) return;
    const tag = `@${name}`;
    mentionIds.current.set(tag, id);
    setDraft(draft.slice(0, m.index + m[1].length) + tag + " ");
    setMentionQ(null);
  }
  function attach() {
    if (Platform.OS !== "web") { setErr("Attaching files works in the web app for now."); return; }
    const input = document.createElement("input");
    input.type = "file";
    input.onchange = () => { const f = input.files?.[0]; if (f) uploadFile(f); };
    input.click();
  }
  async function uploadFile(file: File) {
    if (!active) return;
    if (file.size > MAX_FILE) { setErr("File too large (max 25 MB)"); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (draft.trim()) fd.append("message", draft.trim());
      if (replyTo) fd.append("replyToId", String(replyTo.id));
      const mids = mentionedFor(draft);
      if (mids.length) fd.append("mentionedUserIds", JSON.stringify(mids));
      const msg = await api<Message>(`/chat/rooms/${active.id}/files`, { method: "POST", body: fd });
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]));
      setDraft(""); setReplyTo(null); mentionIds.current.clear(); setErr(null);
    } catch (e) { setErr((e as Error).message); } finally { setUploading(false); }
  }

  // ── group management ──
  const [addMode, setAddMode] = useState(false);
  const [addPicked, setAddPicked] = useState<number[]>([]);
  const [renameTo, setRenameTo] = useState("");
  async function refreshActive() {
    if (!active) return;
    const list = await api<Room[]>("/chat/rooms");
    setRooms(list);
    const fresh = list.find((r) => r.id === active.id);
    if (fresh) setActive(fresh);
  }
  async function groupCall(fn: () => Promise<unknown>, after?: () => void) {
    try { await fn(); await refreshActive(); after?.(); setErr(null); } catch (e) { setErr((e as Error).message); }
  }
  function openInfo() {
    if (!active?.isGroup) return;
    setRenameTo(active.name ?? ""); setAddMode(false); setAddPicked([]); setShowInfo(true);
  }
  async function startAdd() {
    setAddMode(true);
    if (!contacts.length) { try { setContacts(await api<typeof contacts>("/chat/contacts")); } catch (e) { setErr((e as Error).message); } }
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
  async function clearChat() {
    if (!active) return;
    setConfirmBusy(true);
    try {
      for (let i = 0; i < 20; i++) {
        const page = (await api<Message[]>(`/chat/rooms/${active.id}/messages`)) ?? [];
        if (!page.length) break;
        await Promise.all(page.map((m) => api(`/chat/messages/${m.id}?mode=me`, { method: "DELETE" }).catch(() => {})));
      }
      setMessages([]); setPinned(null); setHasMore(false); setErr(null);
      await loadRooms();
    } catch (e) { setErr((e as Error).message); }
    setConfirmBusy(false); setConfirm(null);
  }
  async function leaveGroupNow() {
    if (!active) return;
    setConfirmBusy(true);
    await groupCall(() => api(`/chat/rooms/${active.id}/leave`, { method: "POST" }), () => { setActive(null); loadRooms(); });
    setConfirmBusy(false); setConfirm(null);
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
              <TouchableOpacity style={{ flex: 1 }} activeOpacity={active.isGroup ? 0.6 : 1} onPress={openInfo} accessibilityRole={active.isGroup ? "button" : undefined} accessibilityLabel={active.isGroup ? "Group info" : undefined}>
                <Text style={styles.chatHeaderName} numberOfLines={1}>{roomLabel(active)}</Text>
                {active.isGroup && <Text style={{ fontSize: 17, color: "#57534E" }} numberOfLines={1}>{active.members.length} members · tap for info</Text>}
                {!active.isGroup && !!lastSeenText(active.peer) && (
                  <Text style={{ fontSize: 17, color: active.peer?.online ? "#16A34A" : "#57534E" }}>{lastSeenText(active.peer)}</Text>
                )}
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={toggleMute} style={{ padding: 10 }} accessibilityRole="button" accessibilityLabel={active.isMuted ? "Unmute chat" : "Mute chat"}>
              <Ionicons name={active.isMuted ? "notifications-off-outline" : "notifications-outline"} size={22} color="#44403C" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowMenu(true)} style={{ padding: 10 }} accessibilityRole="button" accessibilityLabel="More options">
              <Ionicons name="ellipsis-vertical" size={22} color="#44403C" />
            </TouchableOpacity>
          </View>
          {pinned && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#FFF1E6", borderBottomWidth: 1, borderBottomColor: "#F0E6D8" }}>
              <Ionicons name="pin-outline" size={16} color="#C2410C" />
              <Text style={{ flex: 1, fontSize: 17, color: "#1F2933" }} numberOfLines={1}><Text style={{ fontWeight: "700" }}>{pinned.sender.name}: </Text>{pinned.message}</Text>
              <TouchableOpacity onPress={() => doPin(pinned)} style={{ padding: 6 }} accessibilityLabel="Unpin message"><Text style={{ color: "#57534E" }}>✕</Text></TouchableOpacity>
            </View>
          )}

          {/* Messages */}
          <FlatList
            data={messages}
            keyExtractor={(m) => String(m.id)}
            inverted
            onEndReached={loadOlder}
            onEndReachedThreshold={0.4}
            ListFooterComponent={hasMore ? <ActivityIndicator color="#C2410C" style={{ marginVertical: 12 }} /> : null}
            contentContainerStyle={{ padding: sc(12) }}
            renderItem={({ item: m }) => {
              const isMine = m.sender.id === me?.id;
              const grouped = new Map<string, { n: number; mine: boolean }>();
              for (const r of m.reactions ?? []) {
                const c = grouped.get(r.emoji) ?? { n: 0, mine: false };
                c.n++; if (r.userId === me?.id) c.mine = true;
                grouped.set(r.emoji, c);
              }
              const fg = isMine ? "#fff" : "#1C1917";
              if (m.isSystem) {
                return (
                  <View style={{ alignItems: "center", marginVertical: 6 }}>
                    <Text style={{ fontSize: 17, color: "#57534E", backgroundColor: "#F5F5F4", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, overflow: "hidden", textAlign: "center" }}>{m.message}</Text>
                  </View>
                );
              }
              const mentioned = (m.mentions ?? []).map((x) => active.members.find((u) => u.id === x.mentionedId)?.name).filter(Boolean) as string[];
              return (
                <View style={[styles.msgRow, isMine && styles.msgRowMine]}>
                  {!isMine && active.isGroup && <Text style={styles.msgSender}>{m.sender.name}</Text>}
                  <TouchableOpacity activeOpacity={0.85} onPress={() => setMenuMsg(m)} onLongPress={() => setMenuMsg(m)} accessibilityLabel="Message options">
                    <View style={[styles.msgBubble, isMine ? styles.msgBubbleMine : styles.msgBubbleOther]}>
                      {m.replyTo && !m.deleted && (
                        <View style={{ borderLeftWidth: 4, borderLeftColor: isMine ? "rgba(255,255,255,0.7)" : "#C2410C", backgroundColor: isMine ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.05)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 }}>
                          <Text style={{ fontSize: 17, fontWeight: "700", color: fg }}>{m.replyTo.sender.name}</Text>
                          <Text style={{ fontSize: 17, color: fg, opacity: 0.8 }} numberOfLines={2}>{m.replyTo.deleted ? "This message was deleted" : m.replyTo.message}</Text>
                        </View>
                      )}
                      {!m.deleted && !!m.attachmentPath && <Attachment m={m} mine={isMine} onError={setErr} />}
                      {(m.deleted || !!m.message) && (
                        <Text style={[styles.msgText, isMine && { color: "#fff" }]}>
                          {m.deleted ? <Text style={{ fontStyle: "italic", opacity: 0.7 }}>This message was deleted</Text>
                            : mentioned.length ? mentionParts(m.message ?? "", mentioned) : m.message}
                        </Text>
                      )}
                      {grouped.size > 0 && (
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                          {[...grouped.entries()].map(([emoji, c]) => (
                            <TouchableOpacity key={emoji} onPress={() => doReact(m, emoji)} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.mine ? "#C2410C" : "#E7E1D8", backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 2 }}>
                              <Text style={{ fontSize: 17, color: "#1C1917" }}>{emoji} {c.n}</Text>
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

          {err ? <Text style={{ color: "#B91C1C", textAlign: "center", paddingVertical: 4 }}>{err}</Text> : null}
          {(replyTo || editing) && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: "#F5F5F4" }}>
              <View style={{ flex: 1, borderLeftWidth: 4, borderLeftColor: "#C2410C", paddingLeft: 8 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: "#1C1917" }}>{editing ? "Editing message" : `Replying to ${replyTo!.sender.name}`}</Text>
                <Text style={{ fontSize: 17, color: "#57534E" }} numberOfLines={1}>{(editing ?? replyTo)!.message}</Text>
              </View>
              <TouchableOpacity onPress={() => { setReplyTo(null); setEditing(null); setDraft(""); }} style={{ padding: 8 }} accessibilityLabel="Cancel"><Text style={{ color: "#57534E", fontSize: 17 }}>✕</Text></TouchableOpacity>
            </View>
          )}
          <Sheet visible={!!menuMsg} onClose={() => setMenuMsg(null)}>
            {menuMsg && (
              <View style={{ padding: 16, paddingBottom: 28 }}>
                {!menuMsg.deleted && (
                  <View style={{ flexDirection: "row", justifyContent: "space-around", marginBottom: 8 }}>
                    {EMOJIS.map((e) => (
                      <TouchableOpacity key={e} onPress={() => doReact(menuMsg, e)} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#F5F5F4", alignItems: "center", justifyContent: "center" }} accessibilityLabel={`React ${e}`}>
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
                    <Text style={{ fontSize: 17, color: it.danger ? "#B91C1C" : "#1C1917" }}>{it.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </Sheet>
          {showMenu && (
            <>
              <TouchableOpacity activeOpacity={1} onPress={() => setShowMenu(false)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 }} accessibilityLabel="Close menu" />
              <View style={{ position: "absolute", top: 58, right: 10, zIndex: 21, minWidth: 210, backgroundColor: "#fff", borderRadius: 12, paddingVertical: 6, borderWidth: 1, borderColor: "#E7E1D8", shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
                {([
                  active.isGroup && { icon: "people-outline", label: "Group info", run: () => { setShowMenu(false); openInfo(); } },
                  { icon: "star-outline", label: "Starred messages", run: () => { setShowMenu(false); openStarred(); } },
                  { icon: active.isMuted ? "notifications-outline" : "notifications-off-outline", label: active.isMuted ? "Unmute notifications" : "Mute notifications", run: () => { setShowMenu(false); toggleMute(); } },
                  { icon: "trash-outline", label: "Clear chat", danger: true, run: () => { setShowMenu(false); setConfirm("clear"); } },
                  active.isGroup && { icon: "exit-outline", label: "Leave group", danger: true, run: () => { setShowMenu(false); setConfirm("leave"); } },
                ].filter(Boolean) as { icon: string; label: string; danger?: boolean; run: () => void }[]).map((it) => (
                  <TouchableOpacity key={it.label} onPress={it.run} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14 }} accessibilityRole="button">
                    <Ionicons name={it.icon as any} size={20} color={it.danger ? "#B91C1C" : "#44403C"} />
                    <Text style={{ fontSize: 17, color: it.danger ? "#B91C1C" : "#1F2933" }}>{it.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
          <Sheet visible={confirm !== null} onClose={() => !confirmBusy && setConfirm(null)}>
            <View style={{ padding: 20, paddingBottom: 28 }}>
              <Text style={{ fontSize: 19, fontWeight: "700", color: "#1F2933" }}>{confirm === "clear" ? "Clear this chat?" : "Leave this group?"}</Text>
              <Text style={{ fontSize: 17, color: "#57534E", marginTop: 6 }}>
                {confirm === "clear" ? "All messages will be removed for you only. Other people keep their copy." : "You will stop receiving messages from this group."}
              </Text>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
                <TouchableOpacity onPress={() => setConfirm(null)} disabled={confirmBusy} style={{ flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: "#E7E1D8", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontWeight: "700", color: "#44403C" }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={confirm === "clear" ? clearChat : leaveGroupNow} disabled={confirmBusy} style={{ flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: "#B91C1C", alignItems: "center", justifyContent: "center", opacity: confirmBusy ? 0.6 : 1 }}>
                  <Text style={{ fontWeight: "700", color: "#fff" }}>{confirmBusy ? "Please wait…" : confirm === "clear" ? "Clear chat" : "Leave"}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Sheet>
          <Sheet visible={showInfo} onClose={() => setShowInfo(false)}>
            {active.isGroup && (
              <View style={{ padding: 16, paddingBottom: 28, maxHeight: 560 }}>
                <Text style={{ fontSize: 19, fontWeight: "700", color: "#1C1917", marginBottom: 8 }}>Group info</Text>
                {active.isAdmin && (
                  <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                    <TextInput value={renameTo} onChangeText={setRenameTo} maxLength={100} placeholder="Group name" placeholderTextColor="#57534E"
                      style={{ flex: 1, backgroundColor: "#FBF8F3", borderWidth: 1, borderColor: "#E7E1D8", borderRadius: 10, padding: 10, color: "#1C1917" }} />
                    <TouchableOpacity disabled={!renameTo.trim() || renameTo.trim() === active.name}
                      onPress={() => groupCall(() => api(`/chat/rooms/${active.id}`, { method: "PATCH", body: JSON.stringify({ name: renameTo.trim() }) }))}
                      style={{ justifyContent: "center", paddingHorizontal: 16, borderRadius: 10, backgroundColor: "#C2410C", opacity: !renameTo.trim() || renameTo.trim() === active.name ? 0.5 : 1 }}>
                      <Text style={{ color: "#fff", fontWeight: "700" }}>Save</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {addMode ? (
                  <View>
                    <Text style={{ fontSize: 17, fontWeight: "700", color: "#1C1917", marginBottom: 4 }}>Add members</Text>
                    <FlatList
                      data={contacts.filter((c) => !active.members.some((m) => m.id === c.id))}
                      keyExtractor={(c) => String(c.id)} style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled"
                      ListEmptyComponent={<Text style={{ color: "#57534E", padding: 12 }}>{"No one to add"}</Text>}
                      renderItem={({ item: c }) => {
                        const on = addPicked.includes(c.id);
                        return (
                          <TouchableOpacity onPress={() => setAddPicked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))} style={{ flexDirection: "row", alignItems: "center", minHeight: 48, borderBottomWidth: 1, borderBottomColor: "#F5F5F4" }}>
                            <Text style={{ width: 28, fontSize: 19 }}>{on ? "☑" : "☐"}</Text>
                            <Text style={{ fontSize: 17, color: "#1C1917" }}>{c.name}</Text>
                          </TouchableOpacity>
                        );
                      }}
                    />
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                      <TouchableOpacity onPress={() => { setAddMode(false); setAddPicked([]); }} style={{ flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: "#E7E1D8", alignItems: "center", justifyContent: "center" }}><Text style={{ color: "#1C1917", fontWeight: "700" }}>Cancel</Text></TouchableOpacity>
                      <TouchableOpacity disabled={!addPicked.length} onPress={() => groupCall(() => api(`/chat/rooms/${active.id}/members`, { method: "POST", body: JSON.stringify({ userIds: addPicked }) }), () => { setAddMode(false); setAddPicked([]); })}
                        style={{ flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: "#C2410C", alignItems: "center", justifyContent: "center", opacity: addPicked.length ? 1 : 0.5 }}><Text style={{ color: "#fff", fontWeight: "700" }}>Add {addPicked.length || ""}</Text></TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                      <Text style={{ fontSize: 17, fontWeight: "700", color: "#1C1917" }}>{active.members.length} members</Text>
                      {active.isAdmin && <TouchableOpacity onPress={startAdd} style={{ paddingHorizontal: 12, minHeight: 48, justifyContent: "center" }}><Text style={{ color: "#C2410C", fontWeight: "700" }}>+ Add</Text></TouchableOpacity>}
                    </View>
                    <FlatList
                      data={active.members} keyExtractor={(m) => String(m.id)} style={{ maxHeight: 300 }}
                      renderItem={({ item: m }) => (
                        <View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#F5F5F4" }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Text style={{ flex: 1, fontSize: 17, color: "#1C1917" }} numberOfLines={1}>{m.name}{m.id === me?.id ? " (You)" : ""}</Text>
                            {m.isAdmin && <Text style={{ fontSize: 17, fontWeight: "700", color: "#C2410C", backgroundColor: "#FFF1E6", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" }}>Admin</Text>}
                          </View>
                          {active.isAdmin && m.id !== me?.id && (
                            <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
                              <TouchableOpacity onPress={() => groupCall(() => api(`/chat/rooms/${active.id}/admins/${m.id}`, { method: "POST", body: JSON.stringify({ admin: !m.isAdmin }) }))} style={{ minHeight: 48, justifyContent: "center" }}><Text style={{ color: "#57534E", fontSize: 17 }}>{m.isAdmin ? "Remove admin" : "Make admin"}</Text></TouchableOpacity>
                              <TouchableOpacity onPress={() => groupCall(() => api(`/chat/rooms/${active.id}/members/${m.id}`, { method: "DELETE" }))} style={{ minHeight: 48, justifyContent: "center" }}><Text style={{ color: "#B91C1C", fontSize: 17 }}>Remove</Text></TouchableOpacity>
                            </View>
                          )}
                        </View>
                      )}
                    />
                    <TouchableOpacity
                      onPress={() => groupCall(() => api(`/chat/rooms/${active.id}/leave`, { method: "POST" }), () => { setShowInfo(false); setActive(null); })}
                      style={{ marginTop: 12, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: "#B91C1C", alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Leave group</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}
          </Sheet>
          {mentionQ !== null && active.isGroup && (() => {
            const opts = active.members.filter((u) => u.id !== me?.id && u.name.toLowerCase().includes(mentionQ)).slice(0, 5);
            return opts.length ? (
              <View style={{ borderTopWidth: 1, borderTopColor: "#E7E1D8", backgroundColor: "#fff" }}>
                {opts.map((u) => (
                  <TouchableOpacity key={u.id} onPress={() => pickMention(u.name, u.id)} style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 16 }} accessibilityRole="button">
                    <Text style={{ fontSize: 17, color: "#1C1917" }}>@{u.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null;
          })()}
          {/* Input */}
          <View style={styles.inputRow}>
            {!editing && (
              <TouchableOpacity onPress={attach} disabled={uploading} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }} accessibilityRole="button" accessibilityLabel="Attach a file">
                <Ionicons name={uploading ? "hourglass-outline" : "attach-outline"} size={24} color="#44403C" />
              </TouchableOpacity>
            )}
            <TextInput
              style={styles.msgInput}
              value={draft}
              onChangeText={onDraft}
              maxLength={4000}
              placeholder={editing ? "Edit message…" : active.isGroup ? "Type a message… (@ to mention)" : "Type a message…"}
              placeholderTextColor="#57534E"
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
        <Text style={{ fontSize: sc(16), fontWeight: "700", color: "#1C1917" }}>Chats</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity onPress={openStarred} style={{ borderRadius: 20, borderWidth: 1, borderColor: "#C2410C", paddingHorizontal: 14, paddingVertical: 7 }} accessibilityRole="button" accessibilityLabel="Starred messages">
            <Text style={{ color: "#C2410C", fontWeight: "700", fontSize: sc(13) }}>★ Starred</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={openNew} style={{ backgroundColor: "#C2410C", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 7 }}>
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: sc(13) }}>+ New chat</Text>
          </TouchableOpacity>
        </View>
      </View>
      {err ? <Text style={{ color: "#B91C1C", textAlign: "center", marginTop: 8 }}>{err}</Text> : null}
      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#C2410C" size="large" /></View>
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
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {r.peer?.online && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: "#16A34A" }} />}
                  <Text style={[styles.roomName, !!r.unreadCount && { fontWeight: "700" }, { flexShrink: 1 }]} numberOfLines={1}>{roomLabel(r)}</Text>
                  {r.isMuted && <Ionicons name="notifications-off-outline" size={16} color="#57534E" />}
                </View>
                {r.lastMessage?.message && (
                  <Text style={styles.roomPreview} numberOfLines={1}>
                    {r.isGroup && r.lastMessage.senderName ? `${r.lastMessage.senderId === me?.id ? "You" : r.lastMessage.senderName}: ` : ""}{r.lastMessage.message}
                  </Text>
                )}
              </View>
              {!!r.unreadCount && (
                <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: "#C2410C", alignItems: "center", justifyContent: "center", paddingHorizontal: 6, marginRight: 8 }}>
                  <Text style={{ color: "#fff", fontSize: 17, fontWeight: "700" }}>{r.unreadCount > 99 ? "99+" : r.unreadCount}</Text>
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
          <Text style={{ fontSize: 19, fontWeight: "700", color: "#1C1917", marginBottom: 8 }}>Starred messages</Text>
          {starredItems === null ? (
            <ActivityIndicator color="#C2410C" style={{ marginVertical: 20 }} />
          ) : starredItems.length === 0 ? (
            <Text style={{ fontSize: 17, color: "#57534E", paddingVertical: 12 }}>No starred messages yet. Tap a message and choose Star.</Text>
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
                    <Text style={{ fontSize: 17, color: "#57534E" }}>{r ? roomLabel(r) : "Chat"} · {m.sender.name}</Text>
                    <Text style={{ fontSize: 17, color: "#1C1917" }}>{m.message}</Text>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </Sheet>
      <Sheet visible={showNew} onClose={() => setShowNew(false)}>
        <View style={{ padding: sc(16) }}>
          <Text style={{ fontSize: sc(16), fontWeight: "700", color: "#1C1917", marginBottom: 4 }}>New chat</Text>
          <Text style={{ fontSize: sc(12), color: "#57534E", marginBottom: 10 }}>Pick one person for a direct chat, or several for a group.</Text>
          {(picked.length > 1 || groupName) ? (
            <TextInput value={groupName} onChangeText={setGroupName} placeholder="Group name" placeholderTextColor="#57534E"
              style={{ backgroundColor: "#FBF8F3", borderWidth: 1, borderColor: "#E7E1D8", borderRadius: 10, padding: 10, marginBottom: 8, color: "#1C1917" }} />
          ) : null}
          <TextInput value={q} onChangeText={setQ} placeholder="Search people…" placeholderTextColor="#57534E"
            style={{ backgroundColor: "#FBF8F3", borderWidth: 1, borderColor: "#E7E1D8", borderRadius: 10, padding: 10, marginBottom: 8, color: "#1C1917" }} />
          <FlatList
            data={shown}
            keyExtractor={(c) => String(c.id)}
            style={{ maxHeight: sc(280) }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={{ textAlign: "center", color: "#57534E", padding: 16 }}>No people found</Text>}
            renderItem={({ item: c }) => {
              const on = picked.includes(c.id);
              return (
                <TouchableOpacity onPress={() => setPicked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                  style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F5F5F4" }}>
                  <Text style={{ width: 26, fontSize: 19, color: on ? "#C2410C" : "#D1D5DB" }}>{on ? "☑" : "☐"}</Text>
                  <Text style={{ flex: 1, color: "#1C1917", fontSize: sc(14) }}>{c.name}</Text>
                  {c.designation ? <Text style={{ color: "#57534E", fontSize: sc(12) }}>{c.designation}</Text> : null}
                </TouchableOpacity>
              );
            }}
          />
          {newErr ? <Text style={{ color: "#B91C1C", marginTop: 8 }}>{newErr}</Text> : null}
          <TouchableOpacity onPress={createChat} disabled={newBusy}
            style={{ backgroundColor: "#C2410C", borderRadius: 24, paddingVertical: 12, alignItems: "center", marginTop: 12, opacity: newBusy ? 0.6 : 1 }}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>{newBusy ? "Creating…" : "Start chat"}</Text>
          </TouchableOpacity>
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: sc(14), color: "#57534E" },
  chatHeader: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#fff",
    paddingHorizontal: sc(12), paddingVertical: sc(10),
    borderBottomWidth: 1, borderBottomColor: "#F5F5F4",
  },
  backBtn: { padding: sc(8), marginRight: sc(4) },
  backBtnText: { fontSize: sc(24), color: "#C2410C", fontWeight: "700" },
  chatHeaderInfo: { flex: 1, flexDirection: "row", alignItems: "center", gap: sc(10) },
  chatAvatar: {
    width: sc(36), height: sc(36), borderRadius: sc(18),
    backgroundColor: "#C2410C", alignItems: "center", justifyContent: "center",
  },
  chatAvatarText: { color: "#fff", fontWeight: "700", fontSize: sc(14) },
  chatHeaderName: { fontSize: sc(16), lineHeight: sc(22), fontWeight: "700", color: "#1C1917" },
  msgRow: { marginBottom: sc(10), alignItems: "flex-start" },
  msgRowMine: { alignItems: "flex-end" },
  msgSender: { fontSize: sc(12), color: "#57534E", marginBottom: sc(2), marginLeft: sc(4) },
  msgBubble: { maxWidth: width * 0.72, borderRadius: sc(16), padding: sc(10) },
  msgBubbleMine: { backgroundColor: "#C2410C", borderBottomRightRadius: sc(4) },
  msgBubbleOther: { backgroundColor: "#fff", borderBottomLeftRadius: sc(4), borderWidth: 1, borderColor: "#F5F5F4" },
  msgText: { fontSize: sc(14), color: "#1C1917", lineHeight: sc(20) },
  msgTime: { fontSize: sc(12), color: "#57534E", marginTop: sc(2), textAlign: "right" },
  inputRow: {
    flexDirection: "row", alignItems: "flex-end", gap: sc(8),
    backgroundColor: "#fff", padding: sc(10), borderTopWidth: 1, borderTopColor: "#F5F5F4",
  },
  msgInput: {
    flex: 1, backgroundColor: "#F5F5F4", borderRadius: sc(20),
    paddingHorizontal: sc(14), paddingVertical: sc(10),
    fontSize: sc(14), color: "#1C1917", maxHeight: sc(100),
  },
  sendBtn: {
    width: sc(42), height: sc(42), borderRadius: sc(21),
    backgroundColor: "#C2410C", alignItems: "center", justifyContent: "center",
  },
  sendBtnText: { color: "#fff", fontSize: sc(16) },
  roomCard: {
    flexDirection: "row", alignItems: "center", gap: sc(12),
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(14),
    marginBottom: sc(8), borderWidth: 1, borderColor: "#F5F5F4",
  },
  roomAvatar: {
    width: sc(44), height: sc(44), borderRadius: sc(22),
    backgroundColor: "#C2410C", alignItems: "center", justifyContent: "center",
  },
  roomAvatarText: { color: "#fff", fontWeight: "700", fontSize: sc(14) },
  roomName: { fontSize: sc(15), lineHeight: sc(22), fontWeight: "700", color: "#1C1917" },
  roomPreview: { fontSize: sc(13), lineHeight: sc(18), color: "#57534E", marginTop: 2 },
  roomTime: { fontSize: sc(12), color: "#57534E" },
});
