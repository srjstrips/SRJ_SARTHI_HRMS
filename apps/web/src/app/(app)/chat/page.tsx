"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson, authFetch } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { SocketEvents } from "@sarthi/shared";
import { Button, Input, Modal, Field, PageHeader, EmptyState } from "@/components/ui";
import { ChatIcon, PlusIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Peer = { id: number; online: boolean; lastSeenAt: string | null };
type Room = {
  id: number; name: string | null; isGroup: boolean;
  members: { id: number; name: string; isAdmin?: boolean }[];
  isAdmin?: boolean;
  unreadCount: number; isMuted?: boolean; peer?: Peer | null;
  lastMessage: { id: number; message: string | null; createdAt: string; senderId?: number; senderName?: string } | null;
};
type Reaction = { emoji: string; userId: number; user?: { id: number; name: string } };
type Message = {
  id: number; roomId: number; message: string | null;
  attachmentPath: string | null; createdAt: string; deleted: boolean;
  isEdited?: boolean; isPinned?: boolean; starred?: boolean; isSystem?: boolean;
  messageType?: string; attachmentName?: string | null; attachmentSize?: number | null; mimeType?: string | null;
  mentions?: { mentionedId: number }[];
  reactions?: Reaction[];
  replyTo?: { id: number; message: string | null; deleted: boolean; sender: { id: number; name: string } } | null;
  sender: { id: number; name: string };
};

const PAGE = 50;
const EDIT_MS = 10 * 60 * 1000;
const EMOJIS = ["👍", "❤️", "😂", "😮", "🙏"];
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function dayLabel(iso: string) {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}
function lastSeenText(p?: Peer | null): string {
  if (!p) return "";
  if (p.online) return "online";
  if (!p.lastSeenAt) return "";
  const d = new Date(p.lastSeenAt);
  const t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  const time = timeOf(p.lastSeenAt);
  if (d.toDateString() === t.toDateString()) return `last seen today at ${time}`;
  if (d.toDateString() === y.toDateString()) return `last seen yesterday at ${time}`;
  return `last seen ${d.toLocaleDateString([], { day: "numeric", month: "short" })}`;
}
const preview = (m: { message: string | null; deleted?: boolean; attachmentName?: string | null }) =>
  m.deleted ? "This message was deleted" : m.message ?? (m.attachmentName ? `📎 ${m.attachmentName}` : "");
const MAX_FILE = 25 * 1024 * 1024;
const sizeText = (n?: number | null) => (!n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Chat file: image preview (fetched with the login token) or a download chip. */
function Attachment({ m, mine }: { m: Message; mine: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const isImg = m.messageType === "image" && /^image\/(png|jpe?g|gif|webp)$/.test(m.mimeType ?? "");
  useEffect(() => {
    if (!isImg) return;
    let url: string | null = null, dead = false;
    authFetch(`/chat/messages/${m.id}/file`).then((r) => (r.ok ? r.blob() : null)).then((b) => {
      if (b && !dead) { url = URL.createObjectURL(b); setSrc(url); }
    }).catch(() => {});
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [m.id, isImg]);
  async function open(download: boolean) {
    try {
      const r = await authFetch(`/chat/messages/${m.id}/file${download ? "?download=1" : ""}`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message ?? "File not available");
      const url = URL.createObjectURL(await r.blob());
      if (download) { const a = document.createElement("a"); a.href = url; a.download = m.attachmentName ?? "file"; a.click(); }
      else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { toast.error((e as Error).message); }
  }
  return (
    <div className="mb-1">
      {isImg && (src
        ? <button onClick={() => open(false)} aria-label={`Open image ${m.attachmentName ?? ""}`}><img src={src} alt={m.attachmentName ?? "image"} className="max-h-64 max-w-full rounded-md" /></button>
        : <div className="h-32 w-48 animate-pulse rounded-md bg-black/10" />)}
      <button onClick={() => open(true)} className={`mt-1 flex max-w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-base bg-black/5`}>
        <span aria-hidden>📎</span>
        <span className="min-w-0 flex-1 truncate">{m.attachmentName ?? "file"}</span>
        <span className="shrink-0 text-base opacity-70">{sizeText(m.attachmentSize)} ⬇</span>
      </button>
    </div>
  );
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
function Avatar({ name, online, size = 48, selected }: { name: string; online?: boolean; size?: number; selected?: boolean }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span className="grid h-full w-full place-items-center rounded-full bg-brand-light font-semibold text-ink" style={{ fontSize: size * 0.34 }}>{initials(name)}</span>
      {online && !selected && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-green-500" aria-label="online" />}
      {selected && <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full border-2 border-white bg-brand text-white"><CheckIcon /></span>}
    </span>
  );
}
const svg = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24" };
const ClipIcon = ({ s = 20 }: { s?: number }) => <svg {...svg} width={s} height={s}><path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" /></svg>;
const SendIcon = () => <svg {...svg} width={20} height={20}><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7Z" /></svg>;
const SmileIcon = () => <svg {...svg} width={24} height={24}><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><path d="M9 9h.01M15 9h.01" /></svg>;
const StarIcon = ({ filled }: { filled?: boolean }) => <svg {...svg} width={18} height={18} fill={filled ? "currentColor" : "none"}><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z" /></svg>;
const ExpandIcon = ({ on }: { on?: boolean }) => <svg {...svg} width={20} height={20}>{on ? <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" /> : <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />}</svg>;
const TicksIcon = () => <svg {...svg} width={16} height={16} strokeWidth={2.4}><path d="M2 12.5 6.5 17 15 7.5" /><path d="m11 14 1.5 1.5L21 7" /></svg>;
const UsersOutline = ({ s = 18 }: { s?: number }) => <svg {...svg} width={s} height={s}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg>;
const UserOutline = ({ s = 18 }: { s?: number }) => <svg {...svg} width={s} height={s}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>;
const SearchOutline = () => <svg {...svg} width={18} height={18}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
const CHAT_BG = { backgroundColor: "#FBF7F1", backgroundImage: "radial-gradient(rgba(194,65,12,0.06) 1.2px, transparent 1.2px)", backgroundSize: "26px 26px" };
const DotsIcon = () => <svg {...svg} width={20} height={20} fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>;
const TrashIcon = ({ s = 20 }: { s?: number }) => <svg {...svg} width={s} height={s}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>;
const CheckIcon = () => <svg {...svg} width={14} height={14} strokeWidth={3}><path d="m5 12 5 5 9-10" /></svg>;
const SMILEYS = ["😀", "😂", "😊", "😍", "👍", "🙏", "🎉", "❤️", "😢", "😮", "🔥", "✅"];

/** Highlight @Name for people who were actually mentioned. */
function renderText(text: string, names: string[]) {
  if (!names.length) return text;
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const parts = text.split(new RegExp(`(@(?:${esc}))`, "g"));
  return parts.map((p, i) => (i % 2 ? <b key={i} className="rounded bg-yellow-200/80 px-0.5 text-ink">{p}</b> : p));
}

export default function ChatPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [pinned, setPinned] = useState<Message | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [showNew, setShowNew] = useState(false);
  const [showStarred, setShowStarred] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"all" | "direct" | "groups">("all");
  const [full, setFull] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [headMenu, setHeadMenu] = useState(false);
  const [picked, setPicked] = useState<number[]>([]); // chats selected in the list (long press)
  const [confirmClear, setConfirmClear] = useState<number[] | null>(null); // room ids waiting for confirmation
  const [clearEveryone, setClearEveryone] = useState(false);
  const [clearing, setClearing] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const [mentionQ, setMentionQ] = useState<string | null>(null);
  const mentionIds = useRef<Map<string, number>>(new Map()); // "@Name" -> userId
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [typing, setTyping] = useState<Record<number, number>>({}); // roomId -> userId
  const [connected, setConnected] = useState(true);
  const [chatOff, setChatOff] = useState(false);
  const [me, setMe] = useState<{ id: number; name: string } | null>(null);
  const activeRef = useRef<Room | null>(null);
  const meRef = useRef<{ id: number; name: string } | null>(null);
  const typingSent = useRef(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  activeRef.current = active;
  meRef.current = me;

  const loadRooms = useCallback(async () => {
    try { setRooms((await apiJson<Room[]>("/chat/rooms")) ?? []); }
    catch (e) { toast.error((e as Error).message); }
  }, []);

  const loadMessages = useCallback(async (roomId: number) => {
    const [hist, pins] = await Promise.all([
      apiJson<Message[]>(`/chat/rooms/${roomId}/messages`),
      apiJson<Message[]>(`/chat/rooms/${roomId}/pinned`).catch(() => [] as Message[]),
    ]);
    setMessages(hist);
    setPinned(pins[0] ?? null);
    setHasMore(hist.length >= PAGE);
  }, []);

  const markRead = useCallback((roomId: number) => {
    apiJson(`/chat/rooms/${roomId}/read`, { method: "POST" }).catch(() => {});
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)));
  }, []);

  /** Replace a message that changed (edit / delete / reaction / pin). Incoming broadcasts keep MY star state. */
  const applyUpdate = useCallback((m: Message, fromMe: boolean) => {
    if (activeRef.current?.id === m.roomId) {
      setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...m, starred: fromMe ? m.starred : x.starred } : x)));
      setPinned((p) => (m.isPinned ? m : p?.id === m.id ? null : p));
    }
    setRooms((rs) => rs.map((r) => (r.lastMessage?.id === m.id ? { ...r, lastMessage: { ...r.lastMessage, message: preview(m) } } : r)));
  }, []);

  useEffect(() => {
    apiJson<{ id: number; name: string }>("/users/me").then(setMe).catch(() => {});
    loadRooms();
    apiJson<{ enabled: boolean }>("/chat/status").then((s) => setChatOff(!s.enabled)).catch(() => {});
    const sock = getSocket();
    setConnected(sock.connected);

    const onNew = (m: Message) => {
      const mine = m.sender.id === meRef.current?.id;
      const inActive = activeRef.current?.id === m.roomId;
      if (inActive) {
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [m, ...prev]));
        if (!mine) markRead(m.roomId);
      }
      setTyping((t) => { const n = { ...t }; delete n[m.roomId]; return n; });
      setRooms((rs) => {
        const known = rs.find((r) => r.id === m.roomId);
        if (!known) { loadRooms(); return rs; }
        const updated: Room = {
          ...known,
          lastMessage: { id: m.id, message: preview(m) || null, createdAt: m.createdAt, senderId: m.sender.id, senderName: m.sender.name },
          unreadCount: !mine && !inActive && !known.isMuted ? (known.unreadCount ?? 0) + 1 : known.unreadCount,
        };
        return [updated, ...rs.filter((r) => r.id !== m.roomId)];
      });
    };
    const onUpdated = (m: Message) => applyUpdate(m, false);
    // Group membership / name / admins changed (or I was removed).
    const onRoomUpdated = async (e: { roomId: number }) => {
      const list = (await apiJson<Room[]>("/chat/rooms").catch(() => null)) ?? null;
      if (!list) return;
      setRooms(list);
      const cur = activeRef.current;
      if (cur && cur.id === e.roomId) {
        const fresh = list.find((r) => r.id === e.roomId);
        if (!fresh) { setActive(null); setShowInfo(false); toast.info("You are no longer in this group"); }
        else { setActive(fresh); loadMessages(e.roomId).catch(() => {}); }
      }
    };
    const onTyping = (e: { roomId: number; userId: number; isTyping: boolean }) => {
      setTyping((t) => { const n = { ...t }; if (e.isTyping) n[e.roomId] = e.userId; else delete n[e.roomId]; return n; });
      // Safety net: if the "stopped typing" event is lost, clear it ourselves.
      if (e.isTyping) setTimeout(() => setTyping((t) => (t[e.roomId] === e.userId ? (({ [e.roomId]: _x, ...rest }) => rest)(t) : t)), 6000);
    };
    const onPresence = (e: { userId: number; online: boolean; lastSeenAt?: string }) =>
      setRooms((rs) => rs.map((r) => (r.peer?.id === e.userId ? { ...r, peer: { ...r.peer, online: e.online, lastSeenAt: e.lastSeenAt ?? r.peer.lastSeenAt } } : r)));
    // After a reconnect, catch up on anything we missed while offline.
    const onConnect = () => {
      setConnected(true);
      loadRooms();
      if (activeRef.current) loadMessages(activeRef.current.id).catch(() => {});
    };
    const onDisconnect = () => setConnected(false);

    sock.on(SocketEvents.MESSAGE_NEW, onNew);
    sock.on(SocketEvents.MESSAGE_UPDATED, onUpdated);
    sock.on(SocketEvents.ROOM_UPDATED, onRoomUpdated);
    sock.on(SocketEvents.TYPING, onTyping);
    sock.on(SocketEvents.PRESENCE, onPresence);
    sock.on("connect", onConnect);
    sock.on("disconnect", onDisconnect);
    return () => {
      sock.off(SocketEvents.MESSAGE_NEW, onNew);
      sock.off(SocketEvents.MESSAGE_UPDATED, onUpdated);
      sock.off(SocketEvents.ROOM_UPDATED, onRoomUpdated);
      sock.off(SocketEvents.TYPING, onTyping);
      sock.off(SocketEvents.PRESENCE, onPresence);
      sock.off("connect", onConnect);
      sock.off("disconnect", onDisconnect);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [loadRooms, loadMessages, markRead, applyUpdate]);

  function stopTyping(roomId?: number) {
    if (typingTimer.current) { clearTimeout(typingTimer.current); typingTimer.current = null; }
    if (typingSent.current && roomId) getSocket().emit(SocketEvents.TYPING, { roomId, isTyping: false });
    typingSent.current = false;
  }

  async function openRoom(r: Room) {
    stopTyping(activeRef.current?.id);
    setActive(r); setMessages([]); setPinned(null); setHasMore(false); setDraft(""); setReplyTo(null); setEditing(null); setMenuId(null); setLoadingMsgs(true);
    try {
      await loadMessages(r.id);
      markRead(r.id);
    } catch (e) { toast.error((e as Error).message); } finally { setLoadingMsgs(false); }
  }

  async function loadOlder() {
    if (!active || messages.length === 0) return;
    try {
      const older = await apiJson<Message[]>(`/chat/rooms/${active.id}/messages?cursor=${messages[messages.length - 1].id}`);
      setMessages((prev) => [...prev, ...older.filter((o) => !prev.some((p) => p.id === o.id))]);
      setHasMore(older.length >= PAGE);
    } catch (e) { toast.error((e as Error).message); }
  }

  async function send() {
    const text = draft.trim();
    if (!active || !text || sending) return;
    setSending(true);
    stopTyping(active.id);
    try {
      if (editing) {
        const msg = await apiJson<Message>(`/chat/messages/${editing.id}`, { method: "PATCH", body: JSON.stringify({ message: text }) });
        applyUpdate(msg, true);
        setEditing(null); setDraft("");
      } else {
        const msg = await apiJson<Message>(`/chat/rooms/${active.id}/messages`, {
          method: "POST",
          body: JSON.stringify({ message: text, mentionedUserIds: mentionedFor(text), ...(replyTo ? { replyToId: replyTo.id } : {}) }),
        });
        setDraft(""); setReplyTo(null); mentionIds.current.clear(); setMentionQ(null);
        setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [msg, ...prev]));
        setRooms((rs) => {
          const known = rs.find((r) => r.id === active.id);
          if (!known) return rs;
          return [{ ...known, lastMessage: { id: msg.id, message: preview(msg) || null, createdAt: msg.createdAt, senderId: msg.sender.id, senderName: msg.sender.name } }, ...rs.filter((r) => r.id !== active.id)];
        });
      }
    } catch (e) { toast.error((e as Error).message); } finally { setSending(false); }
  }

  const mentionedFor = (text: string) => [...mentionIds.current.entries()].filter(([tag]) => text.includes(tag)).map(([, id]) => id);

  async function sendFile(file: File | undefined) {
    if (!file || !active) return;
    if (file.size > MAX_FILE) { toast.error("File too large (max 25 MB)"); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (draft.trim()) fd.append("message", draft.trim());
      if (replyTo) fd.append("replyToId", String(replyTo.id));
      const mids = mentionedFor(draft);
      if (mids.length) fd.append("mentionedUserIds", JSON.stringify(mids));
      const res = await authFetch(`/chat/rooms/${active.id}/files`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message ?? "Upload failed");
      const msg = (await res.json()) as Message;
      setDraft(""); setReplyTo(null); mentionIds.current.clear();
      setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [msg, ...prev]));
      setRooms((rs) => {
        const known = rs.find((r) => r.id === active.id);
        if (!known) return rs;
        return [{ ...known, lastMessage: { id: msg.id, message: preview(msg) || null, createdAt: msg.createdAt, senderId: msg.sender.id, senderName: msg.sender.name } }, ...rs.filter((r) => r.id !== active.id)];
      });
    } catch (e) { toast.error((e as Error).message); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  function pickMention(name: string, id: number) {
    const m = /(^|\s)@([^\s@]*)$/.exec(draft);
    if (!m) return;
    const tag = `@${name}`;
    mentionIds.current.set(tag, id);
    setDraft(draft.slice(0, m.index + m[1].length) + tag + " ");
    setMentionQ(null);
  }

  function onDraftChange(v: string) {
    setDraft(v);
    const mm = /(^|\s)@([^\s@]*)$/.exec(v);
    setMentionQ(active?.isGroup && mm ? mm[2].toLowerCase() : null);
    if (!active || editing) return;
    if (!typingSent.current && v.length > 0) {
      typingSent.current = true;
      getSocket().emit(SocketEvents.TYPING, { roomId: active.id, isTyping: true });
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => stopTyping(active.id), 2500);
  }

  // ── message actions ────────────────────────────────────────────────────────
  async function react(m: Message, emoji: string) {
    setMenuId(null);
    try {
      const res = await apiJson<{ message: Message }>(`/chat/messages/${m.id}/react`, { method: "POST", body: JSON.stringify({ emoji }) });
      applyUpdate(res.message, true);
    } catch (e) { toast.error((e as Error).message); }
  }
  async function toggleStar(m: Message) {
    setMenuId(null);
    try {
      await apiJson(`/chat/messages/${m.id}/star`, { method: "POST", body: JSON.stringify({ starred: !m.starred }) });
      setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, starred: !m.starred } : x)));
      toast.success(m.starred ? "Removed from starred" : "Starred");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function togglePin(m: Message) {
    setMenuId(null);
    try {
      const res = await apiJson<Message>(`/chat/messages/${m.id}/pin`, { method: "POST", body: JSON.stringify({ pinned: !m.isPinned }) });
      applyUpdate(res, true);
      setMessages((prev) => prev.map((x) => (x.id !== m.id && res.isPinned ? { ...x, isPinned: false } : x)));
    } catch (e) { toast.error((e as Error).message); }
  }
  async function del(m: Message, mode: "me" | "everyone") {
    setMenuId(null);
    if (mode === "everyone" && !confirm("Delete this message for everyone? This cannot be undone.")) return;
    try {
      await apiJson(`/chat/messages/${m.id}?mode=${mode}`, { method: "DELETE" });
      if (mode === "me") setMessages((prev) => prev.filter((x) => x.id !== m.id));
      else applyUpdate({ ...m, deleted: true, message: null, isPinned: false }, true);
    } catch (e) { toast.error((e as Error).message); }
  }
  async function copy(m: Message) {
    setMenuId(null);
    try { await navigator.clipboard.writeText(m.message ?? ""); toast.success("Copied"); } catch { toast.error("Could not copy"); }
  }
  function startEdit(m: Message) { setMenuId(null); setReplyTo(null); setEditing(m); setDraft(m.message ?? ""); }
  function startReply(m: Message) { setMenuId(null); setEditing(null); setReplyTo(m); }
  async function toggleMute() {
    if (!active) return;
    const next = !active.isMuted;
    try {
      await apiJson(`/chat/rooms/${active.id}/preferences`, { method: "POST", body: JSON.stringify({ isMuted: next }) });
      setActive({ ...active, isMuted: next });
      setRooms((rs) => rs.map((r) => (r.id === active.id ? { ...r, isMuted: next } : r)));
      toast.success(next ? "Chat muted — no notifications" : "Chat unmuted");
    } catch (e) { toast.error((e as Error).message); }
  }

  function roomLabel(r: Room): string {
    if (r.name) return r.name;
    const other = r.members.find((m) => m.id !== me?.id);
    return other?.name ?? "Chat";
  }
  const typingName = active && typing[active.id] && typing[active.id] !== me?.id
    ? active.members.find((m) => m.id === typing[active.id])?.name ?? "Someone"
    : null;
  const canEdit = (m: Message) => m.sender.id === me?.id && !m.deleted && !m.attachmentPath && Date.now() - new Date(m.createdAt).getTime() < EDIT_MS;
  const groupReactions = (m: Message) => {
    const map = new Map<string, { count: number; mine: boolean }>();
    for (const r of m.reactions ?? []) {
      const cur = map.get(r.emoji) ?? { count: 0, mine: false };
      cur.count++; if (r.userId === me?.id) cur.mine = true;
      map.set(r.emoji, cur);
    }
    return [...map.entries()];
  };

  const visibleRooms = rooms.filter((r) => r.isGroup || r.lastMessage || active?.id === r.id);
  const shownRooms = visibleRooms.filter((r) =>
    (tab === "all" || (tab === "groups" ? r.isGroup : !r.isGroup)) &&
    (!search.trim() || roomLabel(r).toLowerCase().includes(search.trim().toLowerCase())));
  const selecting = picked.length > 0;
  const startPress = (id: number) => {
    longPressed.current = false;
    pressTimer.current = setTimeout(() => { longPressed.current = true; setPicked((p) => (p.includes(id) ? p : [...p, id])); }, 500);
  };
  const endPress = () => { if (pressTimer.current) clearTimeout(pressTimer.current); };
  const onRowClick = (r: Room) => {
    if (longPressed.current) { longPressed.current = false; return; }
    if (selecting) setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]));
    else openRoom(r);
  };
  async function doClear() {
    if (!confirmClear) return;
    setClearing(true);
    try {
      await Promise.all(confirmClear.map((id) => apiJson(`/chat/rooms/${id}/clear?${clearEveryone ? "mode=everyone&" : ""}${picked.length ? "hide=1" : ""}`, { method: "POST" })));
      if (active && confirmClear.includes(active.id)) {
        setMessages([]); setPinned(null); setHasMore(false);
        // Deleted from the chat list (long-press select): close it so the empty chat disappears from the list.
        if (picked.length) { stopTyping(active.id); setActive(null); }
      }
      toast.success(confirmClear.length > 1 ? `${confirmClear.length} chats cleared` : "Chat cleared"); setClearEveryone(false);
      setPicked([]); setConfirmClear(null);
      await loadRooms();
    } catch (e) { toast.error((e as Error).message); }
    finally { setClearing(false); }
  }
  const fullBtn = (
    <button type="button" onClick={() => setFull((f) => !f)} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"} className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] text-ink hover:bg-surface"><ExpandIcon on={full} /></button>
  );

  return (
    <div className="-mt-4 space-y-3 lg:-mt-6">

      {chatOff && (
        <div role="status" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-base text-red-900">
          Chat is turned off by the administrator. You can read old messages, but sending is disabled.
        </div>
      )}
      {!connected && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-base text-amber-900">
          Connection lost — reconnecting… Messages you send still go through; new messages may be delayed.
        </div>
      )}

      <div className={full ? "fixed inset-0 z-40 flex overflow-hidden bg-card" : "flex h-[calc(100dvh-10rem)] min-h-[460px] overflow-hidden rounded-[16px] border border-line bg-card lg:h-[calc(100dvh-8.5rem)]"}>
        <aside className={`${active ? "hidden md:flex" : "flex"} w-full flex-col border-r border-line bg-white md:w-[24rem]`}>
          {selecting && (
            <div className="flex items-center gap-2 border-b border-divider bg-brand-light px-4 py-3">
              <button type="button" onClick={() => setPicked([])} aria-label="Cancel selection" className="grid h-10 w-10 place-items-center rounded-[10px] text-[1.25rem] text-ink hover:bg-white/60">✕</button>
              <span className="flex-1 text-base font-bold text-ink">{picked.length} selected</span>
              <button type="button" onClick={() => { setClearEveryone(false); setConfirmClear(picked); }} className="flex h-10 items-center gap-2 rounded-[10px] bg-white px-3 text-base font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"><TrashIcon s={18} /> Delete</button>
            </div>
          )}
          <div className="space-y-3 border-b border-divider p-4">
            <div className="flex items-center gap-2">
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[12px] border border-line bg-white px-3 text-ink-muted focus-within:border-brand-600">
                <SearchOutline />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats..." aria-label="Search chats" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted" />
              </label>
              <button type="button" onClick={() => setShowStarred(true)} aria-label="Starred messages" title="Starred messages" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-white text-ink hover:bg-surface md:hidden"><StarIcon /></button>
              <button type="button" onClick={() => setShowNew(true)} aria-label="New chat" title="New chat" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-brand text-white hover:bg-brand-hover"><PlusIcon size={20} /></button>
            </div>
            <div className="flex gap-1.5">
              {([["all", `All (${visibleRooms.length})`, null], ["direct", "Direct", <UserOutline key="u" />], ["groups", "Groups", <UsersOutline key="g" />]] as const).map(([k, label, icon]) => (
                <button key={k} type="button" onClick={() => setTab(k)} className={`flex h-10 items-center gap-1.5 rounded-[10px] px-3 text-base font-semibold transition-colors ${tab === k ? "bg-brand text-white" : "text-ink-secondary hover:bg-surface"}`}>{icon ?? <UsersOutline />}{label}</button>
              ))}
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {shownRooms.map((r) => (
              <li key={r.id}>
                <button onClick={() => onRowClick(r)} onPointerDown={() => startPress(r.id)} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress}
                  onContextMenu={(e) => { e.preventDefault(); setPicked((p) => (p.includes(r.id) ? p : [...p, r.id])); }}
                  className={`flex w-full select-none items-center gap-3 border-b border-divider px-4 py-3.5 text-left transition-colors ${picked.includes(r.id) ? "bg-brand-light" : active?.id === r.id ? "bg-brand-light shadow-[inset_4px_0_0_#C2410C]" : "hover:bg-surface"}`}>
                  <Avatar name={roomLabel(r)} online={!!r.peer?.online} selected={picked.includes(r.id)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-base font-bold text-ink">{roomLabel(r)}{r.isMuted ? " 🔕" : ""}</span>
                      {r.lastMessage && <span className="shrink-0 text-sm text-ink-muted">{timeOf(r.lastMessage.createdAt)}</span>}
                    </div>
                    {r.lastMessage && (
                      <div className="flex items-center gap-1.5 truncate text-base text-ink-muted">
                        {!r.lastMessage.message && <ClipIcon s={14} />}
                        <span className="truncate">{r.lastMessage.message ? `${r.isGroup && r.lastMessage.senderName ? `${r.lastMessage.senderId === me?.id ? "You" : r.lastMessage.senderName}: ` : ""}${r.lastMessage.message}` : "Attachment"}</span>
                      </div>
                    )}
                  </div>
                  {r.unreadCount > 0 && (
                    <span aria-label={`${r.unreadCount} unread`} className={`min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-sm font-bold text-white ${r.isMuted ? "bg-gray-400" : "bg-brand"}`}>
                      {r.unreadCount > 99 ? "99+" : r.unreadCount}
                    </span>
                  )}
                </button>
              </li>
            ))}
            {shownRooms.length === 0 && <li className="px-4 py-6"><EmptyState icon={<ChatIcon size={38} />} title={visibleRooms.length ? "No matching chats" : "No chats yet"} /></li>}
          </ul>
        </aside>

        <section className={`${active ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
          {!active ? (
            <>
              <header className="hidden items-center justify-end border-b border-divider bg-white px-3 py-3 md:flex md:px-5">{fullBtn}</header>
              <div className="flex flex-1 items-center justify-center" style={CHAT_BG}><EmptyState icon={<ChatIcon size={38} />} title="Pick a chat" /></div>
            </>
          ) : (
            <>
              <header className="flex items-center gap-3 border-b border-divider bg-white px-3 py-3 md:px-5">
                <button onClick={() => { stopTyping(active.id); setActive(null); }} aria-label="Back to chats" className="-ml-1 grid h-12 w-12 place-items-center rounded-[12px] text-[1.375rem] leading-none text-ink hover:bg-surface md:hidden">‹</button>
                <div className={`flex min-w-0 flex-1 items-center gap-3 ${active.isGroup ? "cursor-pointer" : ""}`} onClick={() => active.isGroup && setShowInfo(true)} role={active.isGroup ? "button" : undefined} aria-label={active.isGroup ? "Group info" : undefined}>
                  <Avatar name={roomLabel(active)} online={!!rooms.find((r) => r.id === active.id)?.peer?.online} size={52} />
                  <div className="min-w-0">
                    <div className="truncate font-display text-[1.25rem] font-bold leading-tight text-ink">{roomLabel(active)}</div>
                    {typingName ? <div className="text-base text-ink-muted">{typingName} is typing…</div>
                      : !active.isGroup ? <div className={`text-base ${rooms.find((r) => r.id === active.id)?.peer?.online ? "text-green-600" : "text-ink-muted"}`}>{rooms.find((r) => r.id === active.id)?.peer?.online && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-green-500" />}{lastSeenText(rooms.find((r) => r.id === active.id)?.peer ?? active.peer)}</div>
                      : <div className="truncate text-base text-ink-muted">{active.members.map((m) => m.name).join(", ")}</div>}
                  </div>
                </div>
                <div className="hidden md:block">{fullBtn}</div>
                <div className="relative shrink-0">
                  <button type="button" onClick={() => setHeadMenu((v) => !v)} aria-label="More options" aria-expanded={headMenu} className="grid h-11 w-11 place-items-center rounded-[12px] text-ink hover:bg-surface"><DotsIcon /></button>
                  {headMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setHeadMenu(false)} />
                      <div className="absolute right-0 top-12 z-50 w-52 rounded-xl border border-line bg-white py-1 text-base text-ink shadow-lg">
                        {active.isGroup && <MenuBtn onClick={() => { setHeadMenu(false); setShowInfo(true); }}>Group info</MenuBtn>}
                        <MenuBtn onClick={() => { setHeadMenu(false); setShowStarred(true); }}>Starred messages</MenuBtn>
                        <MenuBtn onClick={() => { setHeadMenu(false); toggleMute(); }}>{active.isMuted ? "Unmute notifications" : "Mute notifications"}</MenuBtn>
                        <div className="my-1 border-t border-divider" />
                        <MenuBtn danger onClick={() => { setHeadMenu(false); setClearEveryone(false); setConfirmClear([active.id]); }}>Clear chat for me</MenuBtn>
                        {(!active.isGroup || active.isAdmin) && <MenuBtn danger onClick={() => { setHeadMenu(false); setClearEveryone(true); setConfirmClear([active.id]); }}>Clear chat from both sides</MenuBtn>}
                      </div>
                    </>
                  )}
                </div>
              </header>

              {pinned && (
                <div className="flex items-center gap-2 border-b border-divider bg-brand-light/40 px-4 py-2 text-base">
                  <span aria-hidden>📌</span>
                  <span className="min-w-0 flex-1 truncate text-ink"><b>{pinned.sender.name}:</b> {pinned.message}</span>
                  <button onClick={() => togglePin(pinned)} aria-label="Unpin message" className="px-2 text-ink-muted hover:text-ink">✕</button>
                </div>
              )}

              <div className="flex flex-1 flex-col-reverse gap-3 overflow-y-auto p-3 md:p-5" style={CHAT_BG}>
                {loadingMsgs && <div className="py-6 text-center text-base text-ink-muted">Loading messages…</div>}
                {!loadingMsgs && messages.length === 0 && <div className="py-6 text-center text-base text-ink-muted">No messages yet — say hello 👋</div>}
                {messages.map((m, i) => {
                  const mine = m.sender.id === me?.id;
                  const older = messages[i + 1];
                  const newDay = !older || new Date(older.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                  const reactions = groupReactions(m);
                  if (m.isSystem) {
                    return (
                      <div key={m.id} className="contents">
                        <div className="text-center text-base text-ink-muted"><span className="rounded-full bg-kpi px-3 py-1">{m.message}</span></div>
                        {newDay && <div className="my-1 text-center text-base font-medium text-ink-muted"><span className="rounded-full border border-line bg-white px-4 py-1.5 shadow-sm">{dayLabel(m.createdAt)}</span></div>}
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className="contents">
                      <div className={`group relative flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`relative max-w-[85%] rounded-[18px] px-4 py-3 text-base leading-snug md:max-w-[70%] ${mine ? "bg-[#FFEDD5] text-ink rounded-tr-[4px]" : "border border-line bg-white text-ink rounded-tl-[4px]"}`}>
                          {!mine && active.isGroup && <div className="text-base font-semibold opacity-70">{m.sender.name}</div>}
                          {m.replyTo && !m.deleted && (
                            <div className={`mb-1 rounded border-l-4 px-2 py-1 text-base border-brand bg-black/5`}>
                              <div className="font-semibold">{m.replyTo.sender.name}</div>
                              <div className="line-clamp-2 opacity-80">{m.replyTo.deleted ? "This message was deleted" : m.replyTo.message}</div>
                            </div>
                          )}
                          {!m.deleted && m.attachmentPath && <Attachment m={m} mine={mine} />}
                          <div className="whitespace-pre-wrap break-words">{m.deleted ? <em className="opacity-70">This message was deleted</em> : m.message ? renderText(m.message, (m.mentions ?? []).map((x) => active.members.find((u) => u.id === x.mentionedId)?.name).filter(Boolean) as string[]) : null}</div>
                          {reactions.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {reactions.map(([emoji, r]) => (
                                <button key={emoji} onClick={() => react(m, emoji)} className={`rounded-full border px-2 py-0.5 text-base ${r.mine ? "border-brand bg-white text-ink" : "border-line bg-white/80 text-ink"}`}>{emoji} {r.count}</button>
                              ))}
                            </div>
                          )}
                          <div className={`mt-1 flex items-center justify-end gap-1 text-base ${mine ? "text-[#7C2D12]" : "text-ink-muted"}`}>
                            {m.isPinned && <span aria-label="pinned">📌</span>}
                            {m.starred && <span aria-label="starred">★</span>}
                            {m.isEdited && !m.deleted && <span>edited</span>}
                            <span>{timeOf(m.createdAt)}</span>
                            {mine && !m.deleted && <span className="text-sky-500"><TicksIcon /></span>}
                          </div>
                          <button onClick={(e) => {
                              if (menuId === m.id) { setMenuId(null); return; }
                              const r = e.currentTarget.getBoundingClientRect();
                              const W = 208, vw = window.innerWidth, vh = window.innerHeight;
                              const left = Math.min(Math.max(8, mine ? r.right - W : r.left), vw - W - 8);
                              const below = vh - r.bottom - 12, above = r.top - 12;
                              setMenuStyle(below >= 300 || below >= above
                                ? { left, top: r.bottom + 6, maxHeight: Math.max(160, Math.min(400, below)) }
                                : { left, bottom: vh - r.top + 6, maxHeight: Math.max(160, Math.min(400, above)) });
                              setMenuId(m.id);
                            }} aria-label="Message options" aria-expanded={menuId === m.id}
                            className={`absolute -top-2 ${mine ? "-left-2" : "-right-2"} h-10 w-10 rounded-full border border-line bg-white text-base leading-none text-ink shadow md:opacity-0 md:group-hover:opacity-100 ${menuId === m.id ? "md:opacity-100" : ""}`}>⋯</button>
                          {menuId === m.id && (
                            <>
                              <div className="fixed inset-0 z-40" onClick={() => setMenuId(null)} />
                              <div style={menuStyle} className="fixed z-50 w-52 overflow-y-auto rounded-xl border border-line bg-white py-1 text-base text-ink shadow-lg">
                                {!m.deleted && (
                                  <div className="flex justify-around border-b border-line px-1 pb-1 pt-1">
                                    {EMOJIS.map((e) => <button key={e} onClick={() => react(m, e)} className="rounded-lg px-1.5 py-1 text-base hover:bg-brand-light/50" aria-label={`React ${e}`}>{e}</button>)}
                                  </div>
                                )}
                                {!m.deleted && <MenuBtn onClick={() => startReply(m)}>↩ Reply</MenuBtn>}
                                {!m.deleted && m.message && <MenuBtn onClick={() => copy(m)}>⧉ Copy</MenuBtn>}
                                {!m.deleted && <MenuBtn onClick={() => toggleStar(m)}>{m.starred ? "☆ Unstar" : "★ Star"}</MenuBtn>}
                                {!m.deleted && <MenuBtn onClick={() => togglePin(m)}>{m.isPinned ? "📌 Unpin" : "📌 Pin"}</MenuBtn>}
                                {canEdit(m) && <MenuBtn onClick={() => startEdit(m)}>✎ Edit</MenuBtn>}
                                <MenuBtn onClick={() => del(m, "me")}>🗑 Delete for me</MenuBtn>
                                {mine && !m.deleted && <MenuBtn danger onClick={() => del(m, "everyone")}>🗑 Delete for everyone</MenuBtn>}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                      {newDay && (
                        <div className="my-1 text-center text-base font-medium text-ink-muted"><span className="rounded-full border border-line bg-white px-4 py-1.5 shadow-sm">{dayLabel(m.createdAt)}</span></div>
                      )}
                    </div>
                  );
                })}
                {hasMore && !loadingMsgs && (
                  <button onClick={loadOlder} className="mx-auto my-2 rounded-full border border-line px-4 py-2 text-base text-ink hover:bg-brand-light/50">Load older messages</button>
                )}
              </div>

              {(replyTo || editing) && (
                <div className="flex items-center gap-2 border-t border-divider bg-kpi px-4 py-2 text-base">
                  <div className="min-w-0 flex-1 border-l-4 border-brand pl-2">
                    <div className="font-semibold text-ink">{editing ? "Editing message" : `Replying to ${replyTo!.sender.name}`}</div>
                    <div className="truncate text-ink-muted">{(editing ?? replyTo)!.message}</div>
                  </div>
                  <button onClick={() => { setReplyTo(null); setEditing(null); setDraft(""); }} aria-label="Cancel" className="px-2 text-ink-muted hover:text-ink">✕</button>
                </div>
              )}
              {mentionQ !== null && active.isGroup && (() => {
                const opts = active.members.filter((u) => u.id !== me?.id && u.name.toLowerCase().includes(mentionQ)).slice(0, 6);
                return opts.length ? (
                  <ul role="listbox" aria-label="Mention someone" className="max-h-48 overflow-y-auto border-t border-divider bg-white">
                    {opts.map((u) => (
                      <li key={u.id}><button type="button" role="option" aria-selected={false} onClick={() => pickMention(u.name, u.id)} className="block w-full px-4 py-2 text-left text-base text-ink hover:bg-brand-light/50">@{u.name}</button></li>
                    ))}
                  </ul>
                ) : null;
              })()}
              <form onSubmit={(e) => { e.preventDefault(); send(); }} className="relative flex items-center gap-2.5 border-t border-line bg-white p-3 md:p-4">
                <input ref={fileRef} type="file" className="hidden" onChange={(e) => sendFile(e.target.files?.[0])} />
                {!editing && (
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Attach a file" title="Attach a file (max 25 MB)" className="grid h-12 w-14 shrink-0 place-items-center rounded-[12px] border border-line bg-white text-ink hover:bg-surface disabled:opacity-50">{uploading ? "⏳" : <ClipIcon />}</button>
                )}
                <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[12px] border border-line bg-white px-4 focus-within:border-brand-600">
                  <input value={draft} maxLength={4000} onChange={(e) => onDraftChange(e.target.value)} placeholder={editing ? "Edit message…" : active.isGroup ? "Type a message... (type @ to mention)" : "Type a message..."} aria-label="Type a message" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted" />
                  <button type="button" onClick={() => setShowEmoji((v) => !v)} aria-label="Emoji" className="shrink-0 text-ink-secondary hover:text-ink"><SmileIcon /></button>
                </div>
                {showEmoji && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowEmoji(false)} />
                    <div className="absolute bottom-[calc(100%-4px)] right-24 z-20 grid grid-cols-6 gap-1 rounded-xl border border-line bg-white p-2 shadow-lg">
                      {SMILEYS.map((e) => <button key={e} type="button" onClick={() => { onDraftChange(draft + e); setShowEmoji(false); }} className="rounded-lg px-1.5 py-1 text-[1.25rem] hover:bg-brand-light/50">{e}</button>)}
                    </div>
                  </>
                )}
                <button type="submit" disabled={sending || !draft.trim()} className="flex h-12 shrink-0 items-center gap-2 rounded-[12px] bg-brand px-5 text-base font-semibold text-white hover:bg-brand-hover disabled:opacity-50"><SendIcon />{sending ? "Sending…" : editing ? "Save" : "Send"}</button>
              </form>
            </>
          )}
        </section>
      </div>

      {showInfo && active?.isGroup && (
        <GroupInfoModal
          room={active} me={me}
          onClose={() => setShowInfo(false)}
          onChanged={async () => {
            const list = (await apiJson<Room[]>("/chat/rooms").catch(() => null)) ?? null;
            if (!list) return;
            setRooms(list);
            const fresh = list.find((r) => r.id === active.id);
            if (fresh) setActive(fresh);
          }}
          onLeft={() => { setShowInfo(false); setActive(null); loadRooms(); }}
        />
      )}
      <Modal open={confirmClear !== null} onClose={() => !clearing && (setConfirmClear(null), setClearEveryone(false))}
        title={clearEveryone ? "Clear chat for everyone?" : confirmClear && confirmClear.length > 1 ? `Delete ${confirmClear.length} chats?` : confirmClear && !picked.length ? "Clear this chat?" : "Delete this chat?"}
        footer={<><Button variant="secondary" onClick={() => { setConfirmClear(null); setClearEveryone(false); }} disabled={clearing}>Cancel</Button><Button variant="danger" onClick={doClear} disabled={clearing}>{clearing ? "Please wait…" : clearEveryone ? "Clear for everyone" : "Delete"}</Button></>}>
        <p className="text-base text-ink-secondary">{clearEveryone
          ? "All messages will be removed for everyone in this chat. This cannot be undone."
          : "All messages will be removed for you only. Other people in the chat will still see them."}</p>
      </Modal>
      {showStarred && <StarredModal rooms={rooms} me={me} onClose={() => setShowStarred(false)} onOpen={(roomId) => { const r = rooms.find((x) => x.id === roomId); setShowStarred(false); if (r) openRoom(r); }} />}
      {showNew && (
        <NewChatModal
          onClose={() => setShowNew(false)}
          onCreated={async (roomId) => {
            setShowNew(false);
            const list = (await apiJson<Room[]>("/chat/rooms").catch(() => [])) ?? [];
            setRooms(list);
            const created = roomId ? list.find((r) => r.id === roomId) : undefined;
            if (created) openRoom(created);
          }}
        />
      )}
    </div>
  );
}

function MenuBtn({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`block w-full px-3 py-2 text-left hover:bg-brand-light/50 ${danger ? "text-red-600" : ""}`}>{children}</button>
  );
}

function StarredModal({ rooms, me, onClose, onOpen }: { rooms: Room[]; me: { id: number } | null; onClose: () => void; onOpen: (roomId: number) => void }) {
  const [items, setItems] = useState<{ id: number; message: string | null; createdAt: string; roomId: number; sender: { id: number; name: string } }[] | null>(null);
  useEffect(() => { apiJson<NonNullable<typeof items>>("/chat/starred").then(setItems).catch((e) => { toast.error((e as Error).message); setItems([]); }); }, []);
  const label = (roomId: number) => {
    const r = rooms.find((x) => x.id === roomId);
    if (!r) return "Chat";
    return r.name ?? r.members.find((m) => m.id !== me?.id)?.name ?? "Chat";
  };
  return (
    <Modal open={true} onClose={onClose} title="Starred messages" footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {items === null ? <p className="text-base text-ink-muted">Loading…</p> : items.length === 0 ? (
        <p className="text-base text-ink-muted">No starred messages yet. Open a message’s ⋯ menu and choose Star.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {items.map((m) => (
            <li key={m.id}>
              <button onClick={() => onOpen(m.roomId)} className="block w-full px-1 py-3 text-left hover:bg-brand-light/40">
                <div className="text-base text-ink-muted">{label(m.roomId)} · {m.sender.name} · {dayLabel(m.createdAt)}</div>
                <div className="text-base text-ink">{m.message}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function NewChatModal({ onClose, onCreated }: { onClose: () => void; onCreated: (roomId?: number) => void }) {
  const [contacts, setContacts] = useState<{ id: number; name: string; designation: string | null }[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiJson<typeof contacts>("/chat/contacts").then(setContacts).catch((e) => setErr((e as Error).message));
  }, []);

  const shown = contacts.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function submit() {
    setErr(null);
    if (picked.length === 0) return setErr("Pick at least one person");
    const isGroup = picked.length > 1 || name.trim().length > 0;
    if (isGroup && !name.trim()) return setErr("Give the group a name");
    setBusy(true);
    try {
      const room = isGroup
        ? await apiJson<{ id: number }>("/chat/group", { method: "POST", body: JSON.stringify({ name: name.trim(), memberIds: picked }) })
        : await apiJson<{ id: number }>("/chat/dm", { method: "POST", body: JSON.stringify({ userId: picked[0] }) });
      onCreated(room?.id);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={true} onClose={onClose} title="New chat" footer={
      <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={busy}>{busy ? "Creating…" : "Start chat"}</Button></>
    }>
      <div className="space-y-3">
        {picked.length > 1 || name ? (
          <Field label="Group name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        ) : <p className="text-base text-ink-muted">Pick one person for a direct chat, or several for a group.</p>}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" />
        <ul className="max-h-64 overflow-y-auto divide-y divide-line rounded-lg border border-line">
          {shown.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-base hover:bg-surface-hover">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="accent-brand" />
                <span className="text-ink">{c.name}</span>
                {c.designation && <span className="text-base text-ink-muted">{c.designation}</span>}
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-4 text-center text-base text-ink-muted">No people found</li>}
        </ul>
        {err && <p className="text-base text-danger">{err}</p>}
      </div>
    </Modal>
  );
}


function GroupInfoModal({ room, me, onClose, onChanged, onLeft }: {
  room: Room; me: { id: number } | null; onClose: () => void; onChanged: () => Promise<void>; onLeft: () => void;
}) {
  const [name, setName] = useState(room.name ?? "");
  const [adding, setAdding] = useState(false);
  const [contacts, setContacts] = useState<{ id: number; name: string }[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = !!room.isAdmin;

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try { await fn(); await onChanged(); if (ok) toast.success(ok); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }
  const call = (path: string, method: string, body?: unknown) => apiJson(`/chat/rooms/${room.id}${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });

  useEffect(() => {
    if (!adding) return;
    apiJson<typeof contacts>("/chat/contacts").then(setContacts).catch((e) => toast.error((e as Error).message));
  }, [adding]);
  const candidates = contacts.filter((c) => !room.members.some((m) => m.id === c.id) && c.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <Modal open onClose={onClose} title="Group info" footer={<Button variant="secondary" onClick={() => { if (confirm("Leave this group?")) run(async () => { await call("/leave", "POST"); onLeft(); }); }} disabled={busy}>Leave group</Button>}>
      <div className="space-y-4">
        {isAdmin ? (
          <Field label="Group name">
            <div className="flex gap-2">
              <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
              <Button disabled={busy || !name.trim() || name.trim() === room.name} onClick={() => run(() => call("", "PATCH", { name: name.trim() }), "Group renamed")}>Save</Button>
            </div>
          </Field>
        ) : <div className="font-display text-base text-ink">{room.name}</div>}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-base font-semibold text-ink">{room.members.length} members</span>
            {isAdmin && !adding && <Button variant="secondary" onClick={() => setAdding(true)}><PlusIcon size={14} /> Add</Button>}
          </div>
          {adding && (
            <div className="mb-3 rounded-lg border border-line p-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees…" aria-label="Search employees" />
              <ul className="mt-2 max-h-40 overflow-y-auto">
                {candidates.map((c) => (
                  <li key={c.id}><label className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-base text-ink hover:bg-brand-light/50">
                    <input type="checkbox" className="accent-brand" checked={picked.includes(c.id)} onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} />{c.name}
                  </label></li>
                ))}
                {candidates.length === 0 && <li className="px-2 py-2 text-base text-ink-muted">No one to add</li>}
              </ul>
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => { setAdding(false); setPicked([]); }}>Cancel</Button>
                <Button disabled={busy || picked.length === 0} onClick={() => run(async () => { await call("/members", "POST", { userIds: picked }); setAdding(false); setPicked([]); }, "Members added")}>Add {picked.length || ""}</Button>
              </div>
            </div>
          )}
          <ul className="max-h-64 divide-y divide-divider overflow-y-auto">
            {room.members.map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-2 text-base text-ink">
                <span className="min-w-0 flex-1 truncate">{m.name}{m.id === me?.id ? " (You)" : ""}</span>
                {m.isAdmin && <span className="rounded-full bg-brand-light px-2 py-0.5 text-base font-semibold text-brand">Admin</span>}
                {isAdmin && m.id !== me?.id && (
                  <>
                    <button disabled={busy} onClick={() => run(() => call(`/admins/${m.id}`, "POST", { admin: !m.isAdmin }))} className="rounded px-2 py-1 text-base text-ink-muted hover:bg-brand-light/50">{m.isAdmin ? "Remove admin" : "Make admin"}</button>
                    <button disabled={busy} onClick={() => { if (confirm(`Remove ${m.name} from the group?`)) run(() => call(`/members/${m.id}`, "DELETE")); }} className="rounded px-2 py-1 text-base text-red-600 hover:bg-red-50">Remove</button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
