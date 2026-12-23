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
      <button onClick={() => open(true)} className={`mt-1 flex max-w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[1.125rem] bg-black/5`}>
        <span aria-hidden>📎</span>
        <span className="min-w-0 flex-1 truncate">{m.attachmentName ?? "file"}</span>
        <span className="shrink-0 text-[1.125rem] opacity-70">{sizeText(m.attachmentSize)} ⬇</span>
      </button>
    </div>
  );
}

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
  const [showNew, setShowNew] = useState(false);
  const [showStarred, setShowStarred] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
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
        else setActive(fresh);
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

  return (
    <div className="space-y-4">
      <PageHeader title="Chat" subtitle="Direct and group conversations" action={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setShowStarred(true)}>★ Starred</Button>
          <Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> New chat</Button>
        </div>
      } />

      {chatOff && (
        <div role="status" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[1.125rem] text-red-900">
          Chat is turned off by the administrator. You can read old messages, but sending is disabled.
        </div>
      )}
      {!connected && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[1.125rem] text-amber-900">
          Connection lost — reconnecting… Messages you send still go through; new messages may be delayed.
        </div>
      )}

      <div className="flex h-[calc(100dvh-13rem)] min-h-[460px] overflow-hidden rounded-[16px] border border-line bg-card lg:h-[calc(100dvh-19rem)]">
        <aside className={`${active ? "hidden md:block" : "block"} w-full overflow-y-auto border-r border-line bg-[#FCFAF7] md:w-[22rem]`}>
          <ul>
            {rooms.map((r) => (
              <li key={r.id}>
                <button onClick={() => openRoom(r)} className={`flex w-full items-center gap-3 border-b border-divider px-4 py-4 text-left transition-colors ${active?.id === r.id ? "bg-brand-light shadow-[inset_4px_0_0_#C2410C]" : "hover:bg-surface"}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-[1.125rem] ${r.unreadCount > 0 ? "font-bold" : "font-bold"} text-ink`}>
                        {r.peer?.online && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-green-500" aria-label="online" />}
                        {roomLabel(r)}{r.isMuted ? " 🔕" : ""}
                      </span>
                      {r.lastMessage && <span className="shrink-0 text-[1.125rem] text-ink-muted">{timeOf(r.lastMessage.createdAt)}</span>}
                    </div>
                    {r.lastMessage?.message && (
                      <div className="truncate text-[1.125rem] text-ink-muted">
                        {r.isGroup && r.lastMessage.senderName ? `${r.lastMessage.senderId === me?.id ? "You" : r.lastMessage.senderName}: ` : ""}{r.lastMessage.message}
                      </div>
                    )}
                  </div>
                  {r.unreadCount > 0 && (
                    <span aria-label={`${r.unreadCount} unread`} className={`min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-[1.125rem] font-bold text-white ${r.isMuted ? "bg-gray-400" : "bg-brand"}`}>
                      {r.unreadCount > 99 ? "99+" : r.unreadCount}
                    </span>
                  )}
                </button>
              </li>
            ))}
            {rooms.length === 0 && <li className="px-4 py-6"><EmptyState icon={<ChatIcon size={38} />} title="No chats yet" /></li>}
          </ul>
        </aside>

        <section className={`${active ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
          {!active ? (
            <div className="flex flex-1 items-center justify-center"><EmptyState icon={<ChatIcon size={38} />} title="Pick a chat" /></div>
          ) : (
            <>
              <header className="flex items-center gap-3 border-b border-divider px-3 py-3 md:px-5">
                <button onClick={() => { stopTyping(active.id); setActive(null); }} aria-label="Back to chats" className="-ml-1 grid h-12 w-12 place-items-center rounded-[12px] text-[1.75rem] leading-none text-ink hover:bg-surface md:hidden">‹</button>
                <div className={`min-w-0 flex-1 ${active.isGroup ? "cursor-pointer" : ""}`} onClick={() => active.isGroup && setShowInfo(true)} role={active.isGroup ? "button" : undefined} aria-label={active.isGroup ? "Group info" : undefined}>
                  <div className="truncate font-display text-[1.125rem] font-bold text-ink">{roomLabel(active)}</div>
                  {typingName ? <div className="text-[1.125rem] text-ink-muted">{typingName} is typing…</div>
                    : !active.isGroup ? <div className={`text-[1.125rem] ${rooms.find((r) => r.id === active.id)?.peer?.online ? "text-green-600" : "text-ink-muted"}`}>{lastSeenText(rooms.find((r) => r.id === active.id)?.peer ?? active.peer)}</div>
                    : <div className="truncate text-[1.125rem] text-ink-muted">{active.members.map((m) => m.name).join(", ")}</div>}
                </div>
                <button onClick={toggleMute} aria-label={active.isMuted ? "Unmute chat" : "Mute chat"} title={active.isMuted ? "Unmute" : "Mute"} className="rounded-lg px-3 py-2 text-[1.125rem] hover:bg-brand-light/50">{active.isMuted ? "🔕" : "🔔"}</button>
              </header>

              {pinned && (
                <div className="flex items-center gap-2 border-b border-divider bg-brand-light/40 px-4 py-2 text-[1.125rem]">
                  <span aria-hidden>📌</span>
                  <span className="min-w-0 flex-1 truncate text-ink"><b>{pinned.sender.name}:</b> {pinned.message}</span>
                  <button onClick={() => togglePin(pinned)} aria-label="Unpin message" className="px-2 text-ink-muted hover:text-ink">✕</button>
                </div>
              )}

              <div className="flex flex-1 flex-col-reverse gap-3 overflow-y-auto bg-background p-3 md:p-5">
                {loadingMsgs && <div className="py-6 text-center text-[1.125rem] text-ink-muted">Loading messages…</div>}
                {!loadingMsgs && messages.length === 0 && <div className="py-6 text-center text-[1.125rem] text-ink-muted">No messages yet — say hello 👋</div>}
                {messages.map((m, i) => {
                  const mine = m.sender.id === me?.id;
                  const older = messages[i + 1];
                  const newDay = !older || new Date(older.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                  const reactions = groupReactions(m);
                  if (m.isSystem) {
                    return (
                      <div key={m.id} className="contents">
                        <div className="text-center text-[1.125rem] text-ink-muted"><span className="rounded-full bg-kpi px-3 py-1">{m.message}</span></div>
                        {newDay && <div className="my-1 text-center text-[1.125rem] font-medium text-ink-muted"><span className="rounded-full bg-kpi px-3 py-1">{dayLabel(m.createdAt)}</span></div>}
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className="contents">
                      <div className={`group relative flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`relative max-w-[85%] rounded-[18px] px-4 py-3 text-[1.125rem] leading-snug md:max-w-[70%] ${mine ? "bg-[#FFEDD5] text-ink rounded-tr-[4px]" : "border border-line bg-white text-ink rounded-tl-[4px]"}`}>
                          {!mine && active.isGroup && <div className="text-[1.125rem] font-semibold opacity-70">{m.sender.name}</div>}
                          {m.replyTo && !m.deleted && (
                            <div className={`mb-1 rounded border-l-4 px-2 py-1 text-[1.125rem] border-brand bg-black/5`}>
                              <div className="font-semibold">{m.replyTo.sender.name}</div>
                              <div className="line-clamp-2 opacity-80">{m.replyTo.deleted ? "This message was deleted" : m.replyTo.message}</div>
                            </div>
                          )}
                          {!m.deleted && m.attachmentPath && <Attachment m={m} mine={mine} />}
                          <div className="whitespace-pre-wrap break-words">{m.deleted ? <em className="opacity-70">This message was deleted</em> : m.message ? renderText(m.message, (m.mentions ?? []).map((x) => active.members.find((u) => u.id === x.mentionedId)?.name).filter(Boolean) as string[]) : null}</div>
                          {reactions.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {reactions.map(([emoji, r]) => (
                                <button key={emoji} onClick={() => react(m, emoji)} className={`rounded-full border px-2 py-0.5 text-[1.125rem] ${r.mine ? "border-brand bg-white text-ink" : "border-line bg-white/80 text-ink"}`}>{emoji} {r.count}</button>
                              ))}
                            </div>
                          )}
                          <div className={`mt-1 flex items-center justify-end gap-1 text-[1.125rem] ${mine ? "text-[#7C2D12]" : "text-ink-muted"}`}>
                            {m.isPinned && <span aria-label="pinned">📌</span>}
                            {m.starred && <span aria-label="starred">★</span>}
                            {m.isEdited && !m.deleted && <span>edited</span>}
                            <span>{timeOf(m.createdAt)}</span>
                          </div>
                          <button onClick={() => setMenuId(menuId === m.id ? null : m.id)} aria-label="Message options" aria-expanded={menuId === m.id}
                            className={`absolute -top-2 ${mine ? "-left-2" : "-right-2"} h-10 w-10 rounded-full border border-line bg-white text-[1.125rem] leading-none text-ink shadow md:opacity-0 md:group-hover:opacity-100 ${menuId === m.id ? "md:opacity-100" : ""}`}>⋯</button>
                          {menuId === m.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setMenuId(null)} />
                              <div className={`absolute z-20 top-6 ${mine ? "right-0" : "left-0"} w-52 rounded-xl border border-line bg-white py-1 text-[1.125rem] text-ink shadow-lg`}>
                                {!m.deleted && (
                                  <div className="flex justify-around border-b border-line px-1 pb-1 pt-1">
                                    {EMOJIS.map((e) => <button key={e} onClick={() => react(m, e)} className="rounded-lg px-1.5 py-1 text-[1.125rem] hover:bg-brand-light/50" aria-label={`React ${e}`}>{e}</button>)}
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
                        <div className="my-1 text-center text-[1.125rem] font-medium text-ink-muted"><span className="rounded-full bg-kpi px-3 py-1">{dayLabel(m.createdAt)}</span></div>
                      )}
                    </div>
                  );
                })}
                {hasMore && !loadingMsgs && (
                  <button onClick={loadOlder} className="mx-auto my-2 rounded-full border border-line px-4 py-2 text-[1.125rem] text-ink hover:bg-brand-light/50">Load older messages</button>
                )}
              </div>

              {(replyTo || editing) && (
                <div className="flex items-center gap-2 border-t border-divider bg-kpi px-4 py-2 text-[1.125rem]">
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
                      <li key={u.id}><button type="button" role="option" aria-selected={false} onClick={() => pickMention(u.name, u.id)} className="block w-full px-4 py-2 text-left text-[1.125rem] text-ink hover:bg-brand-light/50">@{u.name}</button></li>
                    ))}
                  </ul>
                ) : null;
              })()}
              <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2.5 border-t border-line bg-white p-3 md:p-4">
                <input ref={fileRef} type="file" className="hidden" onChange={(e) => sendFile(e.target.files?.[0])} />
                {!editing && (
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Attach a file" title="Attach a file (max 25 MB)" className="grid h-[56px] w-[56px] shrink-0 place-items-center rounded-[12px] border-2 border-line bg-white text-[1.5rem] leading-none hover:bg-surface disabled:opacity-50">{uploading ? "⏳" : "📎"}</button>
                )}
                <Input value={draft} maxLength={4000} onChange={(e) => onDraftChange(e.target.value)} placeholder={editing ? "Edit message…" : active.isGroup ? "Message… (type @ to mention)" : "Message…"} aria-label="Type a message" />
                {/* TODO(backend): voice message button (microphone) once audio upload is supported */}
                <Button type="submit" size="lg" disabled={sending || !draft.trim()}>{sending ? "Sending…" : editing ? "Save" : "Send"}</Button>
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
      {items === null ? <p className="text-[1.125rem] text-ink-muted">Loading…</p> : items.length === 0 ? (
        <p className="text-[1.125rem] text-ink-muted">No starred messages yet. Open a message’s ⋯ menu and choose Star.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {items.map((m) => (
            <li key={m.id}>
              <button onClick={() => onOpen(m.roomId)} className="block w-full px-1 py-3 text-left hover:bg-brand-light/40">
                <div className="text-[1.125rem] text-ink-muted">{label(m.roomId)} · {m.sender.name} · {dayLabel(m.createdAt)}</div>
                <div className="text-[1.125rem] text-ink">{m.message}</div>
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
        ) : <p className="text-[1.125rem] text-ink-muted">Pick one person for a direct chat, or several for a group.</p>}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" />
        <ul className="max-h-64 overflow-y-auto divide-y divide-line rounded-lg border border-line">
          {shown.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[1.125rem] hover:bg-surface-hover">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="accent-brand" />
                <span className="text-ink">{c.name}</span>
                {c.designation && <span className="text-[1.125rem] text-ink-muted">{c.designation}</span>}
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-4 text-center text-[1.125rem] text-ink-muted">No people found</li>}
        </ul>
        {err && <p className="text-[1.125rem] text-danger">{err}</p>}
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
        ) : <div className="font-display text-[1.125rem] text-ink">{room.name}</div>}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[1.125rem] font-semibold text-ink">{room.members.length} members</span>
            {isAdmin && !adding && <Button variant="secondary" onClick={() => setAdding(true)}><PlusIcon size={14} /> Add</Button>}
          </div>
          {adding && (
            <div className="mb-3 rounded-lg border border-line p-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees…" aria-label="Search employees" />
              <ul className="mt-2 max-h-40 overflow-y-auto">
                {candidates.map((c) => (
                  <li key={c.id}><label className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[1.125rem] text-ink hover:bg-brand-light/50">
                    <input type="checkbox" className="accent-brand" checked={picked.includes(c.id)} onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} />{c.name}
                  </label></li>
                ))}
                {candidates.length === 0 && <li className="px-2 py-2 text-[1.125rem] text-ink-muted">No one to add</li>}
              </ul>
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => { setAdding(false); setPicked([]); }}>Cancel</Button>
                <Button disabled={busy || picked.length === 0} onClick={() => run(async () => { await call("/members", "POST", { userIds: picked }); setAdding(false); setPicked([]); }, "Members added")}>Add {picked.length || ""}</Button>
              </div>
            </div>
          )}
          <ul className="max-h-64 divide-y divide-divider overflow-y-auto">
            {room.members.map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-2 text-[1.125rem] text-ink">
                <span className="min-w-0 flex-1 truncate">{m.name}{m.id === me?.id ? " (You)" : ""}</span>
                {m.isAdmin && <span className="rounded-full bg-brand-light px-2 py-0.5 text-[1.125rem] font-semibold text-brand">Admin</span>}
                {isAdmin && m.id !== me?.id && (
                  <>
                    <button disabled={busy} onClick={() => run(() => call(`/admins/${m.id}`, "POST", { admin: !m.isAdmin }))} className="rounded px-2 py-1 text-[1.125rem] text-ink-muted hover:bg-brand-light/50">{m.isAdmin ? "Remove admin" : "Make admin"}</button>
                    <button disabled={busy} onClick={() => { if (confirm(`Remove ${m.name} from the group?`)) run(() => call(`/members/${m.id}`, "DELETE")); }} className="rounded px-2 py-1 text-[1.125rem] text-red-600 hover:bg-red-50">Remove</button>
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
