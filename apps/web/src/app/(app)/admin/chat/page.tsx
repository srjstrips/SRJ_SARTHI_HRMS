"use client";
import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { Button, Card, CardHeader, Field, Input, PageHeader, Table, Thead, Th, Tr, Td, Badge } from "@/components/ui";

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
const RETENTION = [[0, "Keep forever"], [30, "30 days"], [90, "90 days"], [180, "180 days"], [365, "1 year"]] as const;

export default function ChatAdminPage() {
  const [role, setRole] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const isSuper = role === "super_admin";

  const load = useCallback(async () => {
    try {
      const [s, o, r, a] = await Promise.all([
        apiJson<Settings>("/chat/admin/settings"), apiJson<Overview>("/chat/admin/overview"),
        apiJson<RoomRow[]>("/chat/admin/rooms"), apiJson<AuditRow[]>("/chat/admin/audit"),
      ]);
      setSettings(s); setOverview(o); setRooms(r); setAudit(a);
    } catch (e) { toast.error((e as Error).message); }
  }, []);
  useEffect(() => {
    apiJson<{ role: string }>("/users/me").then((u) => setRole(u.role)).catch(() => {});
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { await fn(); toast.success(ok); await load(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }
  const save = (patch: Partial<Settings>, ok: string) =>
    run(() => apiJson("/chat/admin/settings", { method: "PATCH", body: JSON.stringify(patch) }), ok);

  const label = (r: RoomRow) => r.name ?? `Direct chat: ${r.members.join(" & ")}`;
  const shown = rooms.filter((r) => label(r).toLowerCase().includes(q.toLowerCase()) || r.members.some((m) => m.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="space-y-4 p-6">
      <PageHeader title="Chat administration" subtitle="Settings, storage and clean-up. Message text of private chats is never shown here." />

      {overview && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Chats", overview.rooms], ["Messages", overview.messages], ["Files", overview.files], ["File storage", mb(overview.storageBytes)]].map(([k, v]) => (
            <Card key={String(k)}><div className="p-4"><div className="text-[1.125rem] text-ink-muted">{k}</div><div className="font-display text-[1.5rem] font-medium text-ink">{v}</div></div></Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Settings" />
        <div className="space-y-4 p-4">
          {!isSuper && <div className="text-[1.125rem] text-ink-muted">Only the Super Admin can change these.</div>}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[1.125rem] font-medium text-ink">Chat is {settings?.enabled === false ? "OFF" : "ON"}</div>
              <div className="text-[1.125rem] text-ink-muted">When off, nobody can send messages or files. Existing messages stay.</div>
            </div>
            <Button variant={settings?.enabled === false ? "primary" : "secondary"} disabled={!isSuper || busy || !settings}
              onClick={() => { if (settings?.enabled === false || confirm("Turn chat off for everyone?")) save({ enabled: !(settings?.enabled ?? true) }, "Chat setting updated"); }}>
              {settings?.enabled === false ? "Turn chat on" : "Turn chat off"}
            </Button>
          </div>
          <Field label="Delete old messages automatically" hint={`Messages (and their files) older than this are removed every day. Pinned messages are kept. Last clean-up: ${when(overview?.lastPurgeAt ?? null)}`}>
            <div className="flex flex-wrap gap-2">
              <select disabled={!isSuper || busy || !settings} value={settings?.retentionDays ?? 0}
                onChange={(e) => {
                  const d = Number(e.target.value);
                  if (d === 0 || confirm(`Messages older than ${d} days will be permanently deleted at the next clean-up. Continue?`)) save({ retentionDays: d }, "Retention updated");
                }}
                className="rounded-lg border border-line bg-white px-3 py-2 text-[1.125rem] text-ink" aria-label="Retention period">
                {RETENTION.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
                {settings && !RETENTION.some(([d]) => d === settings.retentionDays) && <option value={settings.retentionDays}>{settings.retentionDays} days</option>}
              </select>
              {isSuper && (settings?.retentionDays ?? 0) > 0 && (
                <Button variant="secondary" disabled={busy} onClick={() => { if (confirm("Delete all messages older than the retention period now?")) run(async () => { const r = await apiJson<{ deleted: number }>("/chat/admin/purge", { method: "POST" }); toast.info(`${r.deleted} messages deleted`); }, "Clean-up finished"); }}>Run clean-up now</Button>
              )}
            </div>
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="All chats" action={<div className="w-56"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or member…" aria-label="Search chats" /></div>} />
        <div className="overflow-x-auto">
          <Table>
            <Thead><tr><Th>Chat</Th><Th>Members</Th><Th align="right">Messages</Th><Th align="right">Storage</Th><Th>Last activity</Th>{isSuper && <Th align="right">Actions</Th>}</tr></Thead>
            <tbody>
              {shown.map((r) => (
                <Tr key={r.id}>
                  <Td><span className="font-medium text-ink">{label(r)}</span> <Badge tone={r.isGroup ? "brand" : "neutral"}>{r.isGroup ? "Group" : "Direct"}</Badge></Td>
                  <Td className="max-w-[260px] truncate" >{r.members.join(", ")}</Td>
                  <Td align="right">{r.messageCount}</Td>
                  <Td align="right">{mb(r.storageBytes)}</Td>
                  <Td>{when(r.lastActivity)}</Td>
                  {isSuper && (
                    <Td align="right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" disabled={busy || r.messageCount === 0}
                          onClick={() => { if (confirm(`Delete ALL ${r.messageCount} messages and files in "${label(r)}"? This cannot be undone.`)) run(() => apiJson(`/chat/admin/rooms/${r.id}/wipe`, { method: "POST" }), "Chat wiped"); }}>Wipe</Button>
                        <Button variant="secondary" disabled={busy}
                          onClick={() => { if (confirm(`Delete the chat "${label(r)}" completely, including members and messages? This cannot be undone.`)) run(() => apiJson(`/chat/admin/rooms/${r.id}`, { method: "DELETE" }), "Chat deleted"); }}>Delete</Button>
                      </div>
                    </Td>
                  )}
                </Tr>
              ))}
              {shown.length === 0 && <Tr><Td className="text-ink-muted">No chats found</Td></Tr>}
            </tbody>
          </Table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Audit log" />
        <div className="overflow-x-auto">
          <Table>
            <Thead><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Details</Th></tr></Thead>
            <tbody>
              {audit.map((a) => (
                <Tr key={a.id}><Td>{when(a.createdAt)}</Td><Td>{a.actorName ?? "—"}</Td><Td>{ACTIONS[a.action] ?? a.action}</Td><Td className="text-ink-muted">{a.roomId ? `Chat #${a.roomId}: ` : ""}{a.detail}</Td></Tr>
              ))}
              {audit.length === 0 && <Tr><Td className="text-ink-muted">Nothing logged yet</Td></Tr>}
            </tbody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
