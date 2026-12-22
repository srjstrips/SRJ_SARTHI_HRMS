"use client";
import { useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { SocketEvents } from "@sarthi/shared";
import { Button, Input, Modal, Field, PageHeader, EmptyState } from "@/components/ui";
import { ChatIcon, PlusIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Room = {
  id: number; name: string | null; isGroup: boolean;
  members: { id: number; name: string }[];
  lastMessage: { id: number; message: string | null; createdAt: string } | null;
};
type Message = {
  id: number; roomId: number; message: string | null;
  attachmentPath: string | null; createdAt: string; deleted: boolean;
  sender: { id: number; name: string };
};

export default function ChatPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [typingFrom, setTypingFrom] = useState<number | null>(null);
  const [me, setMe] = useState<{ id: number; name: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiJson<{ id: number; name: string }>("/users/me").then(setMe).catch(() => {});
    apiJson<Room[]>("/chat/rooms").then(setRooms).catch((e) => toast.error(e.message));
    const sock = getSocket();
    const onNew = (m: Message) => {
      setRooms((rs) => rs.map((r) => r.id === m.roomId ? { ...r, lastMessage: m as any } : r));
      setMessages((prev) => (prev[0]?.roomId === m.roomId || !prev.length) ? [m, ...prev] : prev);
    };
    const onTyping = (e: { roomId: number; userId: number; isTyping: boolean }) => setTypingFrom(e.isTyping ? e.userId : null);
    sock.on(SocketEvents.MESSAGE_NEW, onNew);
    sock.on(SocketEvents.TYPING, onTyping);
    return () => { sock.off(SocketEvents.MESSAGE_NEW, onNew); sock.off(SocketEvents.TYPING, onTyping); };
  }, []);

  async function openRoom(r: Room) {
    setActive(r); setMessages([]);
    const hist = await apiJson<Message[]>(`/chat/rooms/${r.id}/messages`);
    setMessages(hist);
    const sock = getSocket();
    sock.emit(SocketEvents.JOIN_ROOM, { roomId: r.id });
    sock.emit(SocketEvents.READ, { roomId: r.id });
  }

  async function send() {
    if (!active || !draft.trim()) return;
    getSocket().emit(SocketEvents.MESSAGE, { roomId: active.id, message: draft });
    setDraft("");
  }

  function onTypingChange(v: string) {
    setDraft(v);
    if (!active) return;
    getSocket().emit(SocketEvents.TYPING, { roomId: active.id, isTyping: v.length > 0 });
  }

  function roomLabel(r: Room): string {
    if (r.name) return r.name;
    const other = r.members.find((m) => m.id !== me?.id);
    return other?.name ?? "Chat";
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Chat" subtitle="Direct and group conversations" action={
        <Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> New chat</Button>
      } />

      <div className="flex h-[calc(100vh-14rem)] overflow-hidden rounded-card border border-line bg-card">
        <aside className="w-64 border-r border-line bg-sidebar">
          <ul>
            {rooms.map((r) => (
              <li key={r.id}>
                <button onClick={() => openRoom(r)} className={`block w-full px-4 py-3 text-left text-[14px] transition-colors ${active?.id === r.id ? "bg-brand-light" : "hover:bg-brand-light/50"}`}>
                  <div className="font-medium text-ink">{roomLabel(r)}</div>
                  {r.lastMessage?.message && <div className="truncate text-[12px] text-ink-muted">{r.lastMessage.message}</div>}
                </button>
              </li>
            ))}
            {rooms.length === 0 && <li className="px-4 py-6"><EmptyState icon={<ChatIcon size={38} />} title="No chats yet" /></li>}
          </ul>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          {!active ? (
            <div className="flex flex-1 items-center justify-center"><EmptyState icon={<ChatIcon size={38} />} title="Pick a chat" /></div>
          ) : (
            <>
              <header className="border-b border-divider px-5 py-3">
                <div className="font-display text-[15px] font-medium text-ink">{roomLabel(active)}</div>
                {typingFrom && typingFrom !== me?.id && <div className="text-[12px] text-ink-muted">typing…</div>}
              </header>
              <div ref={scrollRef} className="flex flex-1 flex-col-reverse gap-2 overflow-y-auto p-4">
                {messages.map((m) => {
                  const mine = m.sender.id === me?.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[70%] rounded-lg px-3 py-2 text-[14px] ${mine ? "bg-brand text-white" : "bg-kpi text-ink"}`}>
                        {!mine && <div className="text-[11px] opacity-70">{m.sender.name}</div>}
                        <div>{m.deleted ? <em>deleted</em> : m.message}</div>
                        <div className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-ink-muted"}`}>
                          {new Date(m.createdAt).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-divider p-3">
                <Input value={draft} onChange={(e) => onTypingChange(e.target.value)} placeholder="Message…" />
                <Button type="submit">Send</Button>
              </form>
            </>
          )}
        </section>
      </div>

      {showNew && <NewChatModal onClose={() => setShowNew(false)} onCreated={async () => { setShowNew(false); setRooms(await apiJson<Room[]>("/chat/rooms")); }} />}
    </div>
  );
}

function NewChatModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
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
      if (isGroup) await apiJson("/chat/group", { method: "POST", body: JSON.stringify({ name: name.trim(), memberIds: picked }) });
      else await apiJson("/chat/dm", { method: "POST", body: JSON.stringify({ userId: picked[0] }) });
      onCreated();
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
