"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { SocketEvents } from "@sarthi/shared";
import { Button, Input, Modal, Field, PageHeader, EmptyState } from "@/components/ui";
import { ChatIcon, PlusIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Room = {
  id: number; name: string | null; isGroup: boolean;
  members: { id: number; name: string }[];
  unreadCount: number;
  lastMessage: { id: number; message: string | null; createdAt: string; senderId?: number; senderName?: string } | null;
};
type Message = {
  id: number; roomId: number; message: string | null;
  attachmentPath: string | null; createdAt: string; deleted: boolean;
  sender: { id: number; name: string };
};

const PAGE = 50;
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function dayLabel(iso: string) {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

export default function ChatPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [typing, setTyping] = useState<Record<number, number>>({}); // roomId -> userId
  const [connected, setConnected] = useState(true);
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
    const hist = await apiJson<Message[]>(`/chat/rooms/${roomId}/messages`);
    setMessages(hist);
    setHasMore(hist.length >= PAGE);
  }, []);

  const markRead = useCallback((roomId: number) => {
    apiJson(`/chat/rooms/${roomId}/read`, { method: "POST" }).catch(() => {});
    setRooms((rs) => rs.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)));
  }, []);

  useEffect(() => {
    apiJson<{ id: number; name: string }>("/users/me").then(setMe).catch(() => {});
    loadRooms();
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
          lastMessage: { id: m.id, message: m.message, createdAt: m.createdAt, senderId: m.sender.id, senderName: m.sender.name },
          unreadCount: !mine && !inActive ? (known.unreadCount ?? 0) + 1 : known.unreadCount,
        };
        return [updated, ...rs.filter((r) => r.id !== m.roomId)];
      });
    };
    const onTyping = (e: { roomId: number; userId: number; isTyping: boolean }) => {
      setTyping((t) => { const n = { ...t }; if (e.isTyping) n[e.roomId] = e.userId; else delete n[e.roomId]; return n; });
      // Safety net: if the "stopped typing" event is lost, clear it ourselves.
      if (e.isTyping) setTimeout(() => setTyping((t) => (t[e.roomId] === e.userId ? (({ [e.roomId]: _x, ...rest }) => rest)(t) : t)), 6000);
    };
    // After a reconnect, catch up on anything we missed while offline.
    const onConnect = () => {
      setConnected(true);
      loadRooms();
      if (activeRef.current) loadMessages(activeRef.current.id).catch(() => {});
    };
    const onDisconnect = () => setConnected(false);

    sock.on(SocketEvents.MESSAGE_NEW, onNew);
    sock.on(SocketEvents.TYPING, onTyping);
    sock.on("connect", onConnect);
    sock.on("disconnect", onDisconnect);
    return () => {
      sock.off(SocketEvents.MESSAGE_NEW, onNew);
      sock.off(SocketEvents.TYPING, onTyping);
      sock.off("connect", onConnect);
      sock.off("disconnect", onDisconnect);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [loadRooms, loadMessages, markRead]);

  function stopTyping(roomId?: number) {
    if (typingTimer.current) { clearTimeout(typingTimer.current); typingTimer.current = null; }
    if (typingSent.current && roomId) getSocket().emit(SocketEvents.TYPING, { roomId, isTyping: false });
    typingSent.current = false;
  }

  async function openRoom(r: Room) {
    stopTyping(activeRef.current?.id);
    setActive(r); setMessages([]); setHasMore(false); setDraft(""); setLoadingMsgs(true);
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
      const msg = await apiJson<Message>(`/chat/rooms/${active.id}/messages`, { method: "POST", body: JSON.stringify({ message: text }) });
      setDraft("");
      setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [msg, ...prev]));
      setRooms((rs) => {
        const known = rs.find((r) => r.id === active.id);
        if (!known) return rs;
        return [{ ...known, lastMessage: { id: msg.id, message: msg.message, createdAt: msg.createdAt, senderId: msg.sender.id, senderName: msg.sender.name } }, ...rs.filter((r) => r.id !== active.id)];
      });
    } catch (e) { toast.error((e as Error).message); } finally { setSending(false); }
  }

  function onDraftChange(v: string) {
    setDraft(v);
    if (!active) return;
    if (!typingSent.current && v.length > 0) {
      typingSent.current = true;
      getSocket().emit(SocketEvents.TYPING, { roomId: active.id, isTyping: true });
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => stopTyping(active.id), 2500);
  }

  function roomLabel(r: Room): string {
    if (r.name) return r.name;
    const other = r.members.find((m) => m.id !== me?.id);
    return other?.name ?? "Chat";
  }
  const typingName = active && typing[active.id] && typing[active.id] !== me?.id
    ? active.members.find((m) => m.id === typing[active.id])?.name ?? "Someone"
    : null;

  return (
    <div className="space-y-4">
      <PageHeader title="Chat" subtitle="Direct and group conversations" action={
        <Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> New chat</Button>
      } />

      {!connected && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[14px] text-amber-900">
          Connection lost — reconnecting… Messages you send still go through; new messages may be delayed.
        </div>
      )}

      <div className="flex h-[calc(100dvh-14rem)] min-h-[420px] overflow-hidden rounded-card border border-line bg-card">
        <aside className={`${active ? "hidden md:block" : "block"} w-full overflow-y-auto border-r border-line bg-sidebar md:w-72`}>
          <ul>
            {rooms.map((r) => (
              <li key={r.id}>
                <button onClick={() => openRoom(r)} className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${active?.id === r.id ? "bg-brand-light" : "hover:bg-brand-light/50"}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-[15px] ${r.unreadCount > 0 ? "font-bold" : "font-medium"} text-ink`}>{roomLabel(r)}</span>
                      {r.lastMessage && <span className="shrink-0 text-[12px] text-ink-muted">{timeOf(r.lastMessage.createdAt)}</span>}
                    </div>
                    {r.lastMessage?.message && (
                      <div className="truncate text-[13px] text-ink-muted">
                        {r.isGroup && r.lastMessage.senderName ? `${r.lastMessage.senderId === me?.id ? "You" : r.lastMessage.senderName}: ` : ""}{r.lastMessage.message}
                      </div>
                    )}
                  </div>
                  {r.unreadCount > 0 && (
                    <span aria-label={`${r.unreadCount} unread`} className="min-w-[22px] rounded-full bg-brand px-1.5 py-0.5 text-center text-[12px] font-bold text-white">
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
                <button onClick={() => { stopTyping(active.id); setActive(null); }} aria-label="Back to chats" className="-ml-1 rounded-lg px-2 py-1 text-[22px] leading-none text-ink md:hidden">‹</button>
                <div className="min-w-0">
                  <div className="truncate font-display text-[16px] font-medium text-ink">{roomLabel(active)}</div>
                  {typingName && <div className="text-[13px] text-ink-muted">{typingName} is typing…</div>}
                  {!typingName && active.isGroup && <div className="truncate text-[12px] text-ink-muted">{active.members.map((m) => m.name).join(", ")}</div>}
                </div>
              </header>
              <div className="flex flex-1 flex-col-reverse gap-2 overflow-y-auto p-3 md:p-4">
                {loadingMsgs && <div className="py-6 text-center text-[14px] text-ink-muted">Loading messages…</div>}
                {!loadingMsgs && messages.length === 0 && <div className="py-6 text-center text-[14px] text-ink-muted">No messages yet — say hello 👋</div>}
                {messages.map((m, i) => {
                  const mine = m.sender.id === me?.id;
                  const older = messages[i + 1];
                  const newDay = !older || new Date(older.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                  return (
                    <div key={m.id} className="contents">
                      <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[85%] rounded-lg px-3 py-2 text-[15px] md:max-w-[70%] ${mine ? "bg-brand text-white" : "bg-kpi text-ink"}`}>
                          {!mine && active.isGroup && <div className="text-[12px] font-semibold opacity-70">{m.sender.name}</div>}
                          <div className="whitespace-pre-wrap break-words">{m.deleted ? <em>deleted</em> : m.message}</div>
                          <div className={`mt-1 text-right text-[12px] ${mine ? "text-white/80" : "text-ink-muted"}`}>{timeOf(m.createdAt)}</div>
                        </div>
                      </div>
                      {newDay && (
                        <div className="my-1 text-center text-[12px] font-medium text-ink-muted"><span className="rounded-full bg-kpi px-3 py-1">{dayLabel(m.createdAt)}</span></div>
                      )}
                    </div>
                  );
                })}
                {hasMore && !loadingMsgs && (
                  <button onClick={loadOlder} className="mx-auto my-2 rounded-full border border-line px-4 py-2 text-[14px] text-ink hover:bg-brand-light/50">Load older messages</button>
                )}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-divider p-3">
                <Input value={draft} maxLength={4000} onChange={(e) => onDraftChange(e.target.value)} placeholder="Message…" aria-label="Type a message" />
                <Button type="submit" disabled={sending || !draft.trim()}>{sending ? "Sending…" : "Send"}</Button>
              </form>
            </>
          )}
        </section>
      </div>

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
        ) : <p className="text-[12px] text-ink-muted">Pick one person for a direct chat, or several for a group.</p>}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" />
        <ul className="max-h-64 overflow-y-auto divide-y divide-line rounded-lg border border-line">
          {shown.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[14px] hover:bg-surface-hover">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="accent-brand" />
                <span className="text-ink">{c.name}</span>
                {c.designation && <span className="text-[12px] text-ink-muted">{c.designation}</span>}
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-4 text-center text-[13px] text-ink-muted">No people found</li>}
        </ul>
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
