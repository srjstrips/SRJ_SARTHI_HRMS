"use client";
import { useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { SocketEvents } from "@sarthi/shared";

type Room = {
  id: number;
  name: string | null;
  isGroup: boolean;
  members: { id: number; name: string }[];
  lastMessage: { id: number; message: string | null; createdAt: string } | null;
};

type Message = {
  id: number;
  roomId: number;
  message: string | null;
  attachmentPath: string | null;
  createdAt: string;
  deleted: boolean;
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
    apiJson<Room[]>("/chat/rooms").then(setRooms).catch((e) => alert(e.message));

    const sock = getSocket();
    const onNew = (m: Message) => {
      setRooms((rs) =>
        rs.map((r) =>
          r.id === m.roomId ? { ...r, lastMessage: m as any } : r,
        ),
      );
      setMessages((prev) => (prev[0]?.roomId === m.roomId || !prev.length) ? [m, ...prev] : prev);
    };
    const onTyping = (e: { roomId: number; userId: number; isTyping: boolean }) => {
      setTypingFrom(e.isTyping ? e.userId : null);
    };
    sock.on(SocketEvents.MESSAGE_NEW, onNew);
    sock.on(SocketEvents.TYPING, onTyping);
    return () => {
      sock.off(SocketEvents.MESSAGE_NEW, onNew);
      sock.off(SocketEvents.TYPING, onTyping);
    };
  }, []);

  async function openRoom(r: Room) {
    setActive(r);
    setMessages([]);
    const hist = await apiJson<Message[]>(`/chat/rooms/${r.id}/messages`);
    setMessages(hist);
    const sock = getSocket();
    sock.emit(SocketEvents.JOIN_ROOM, { roomId: r.id });
    sock.emit(SocketEvents.READ, { roomId: r.id });
  }

  async function send() {
    if (!active || !draft.trim()) return;
    const sock = getSocket();
    sock.emit(SocketEvents.MESSAGE, { roomId: active.id, message: draft });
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
    <main className="mx-auto h-[calc(100vh-48px)] max-w-6xl p-4">
      <div className="flex h-full overflow-hidden rounded border border-slate-200">
        <aside className="w-64 border-r border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between p-3">
            <h2 className="font-semibold">Chats</h2>
            <button onClick={() => setShowNew(true)} className="text-xs text-slate-600 underline">
              + New
            </button>
          </div>
          <ul>
            {rooms.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => openRoom(r)}
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 ${active?.id === r.id ? "bg-white" : ""}`}
                >
                  <div className="font-medium">{roomLabel(r)}</div>
                  {r.lastMessage?.message && (
                    <div className="truncate text-xs text-slate-500">{r.lastMessage.message}</div>
                  )}
                </button>
              </li>
            ))}
            {rooms.length === 0 && (
              <li className="p-3 text-sm text-slate-500">No chats yet.</li>
            )}
          </ul>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          {!active ? (
            <div className="flex flex-1 items-center justify-center text-slate-500">
              Pick a chat
            </div>
          ) : (
            <>
              <header className="border-b border-slate-200 p-3">
                <div className="font-medium">{roomLabel(active)}</div>
                {typingFrom && typingFrom !== me?.id && (
                  <div className="text-xs text-slate-500">typing…</div>
                )}
              </header>
              <div ref={scrollRef} className="flex flex-1 flex-col-reverse gap-2 overflow-y-auto p-3">
                {messages.map((m) => {
                  const mine = m.sender.id === me?.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
                        {!mine && <div className="text-xs opacity-70">{m.sender.name}</div>}
                        <div>{m.deleted ? <em>deleted</em> : m.message}</div>
                        <div className={`mt-1 text-[10px] ${mine ? "text-slate-300" : "text-slate-500"}`}>
                          {new Date(m.createdAt).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form
                onSubmit={(e) => { e.preventDefault(); send(); }}
                className="flex gap-2 border-t border-slate-200 p-3"
              >
                <input
                  className="flex-1 rounded border px-3 py-2 text-sm"
                  placeholder="Message…"
                  value={draft}
                  onChange={(e) => onTypingChange(e.target.value)}
                />
                <button className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Send</button>
              </form>
            </>
          )}
        </section>
      </div>

      {showNew && <NewChatModal onClose={() => setShowNew(false)} onCreated={async () => {
        setShowNew(false);
        const list = await apiJson<Room[]>("/chat/rooms");
        setRooms(list);
      }} />}
    </main>
  );
}

function NewChatModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [ids, setIds] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    const memberIds = ids
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (memberIds.length === 0) {
      setErr("At least one user ID required");
      return;
    }
    setBusy(true);
    try {
      await apiJson("/chat/rooms", {
        method: "POST",
        body: JSON.stringify({ memberIds, name: name || undefined }),
      });
      onCreated();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded bg-white p-6">
        <h2 className="text-lg font-semibold">New chat</h2>
        <div className="mt-4 space-y-3">
          <input className="w-full rounded border px-3 py-2" placeholder="Group name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="w-full rounded border px-3 py-2" placeholder="Member user IDs, comma separated" value={ids} onChange={(e) => setIds(e.target.value)} />
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded border px-4 py-2 text-sm">Cancel</button>
          <button onClick={submit} disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            {busy ? "Creating…" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
