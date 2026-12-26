"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiJson, authFetch } from "@/lib/api";
import { toast } from "@/lib/toast";
import { BTN_OUTLINE, BTN_PRIMARY, CARD, Empty, INPUT, PageTitle } from "@/components/kit";
import { Modal } from "@/components/ui";
import { FileIcon, FolderIcon, UploadIcon } from "@/components/icons";

type Folder = { id: number; name: string; items: number; updatedAt: string };
type DFile = { id: number; name: string; size: number; mime: string; updatedAt: string };
type Listing = {
  owner: { id: number; name: string };
  folder: { id: number; name: string; parentId: number | null } | null;
  breadcrumb: { id: number; name: string }[];
  folders: Folder[];
  files: DFile[];
  usage: { used: number; files: number; limit: number };
  limits: { maxFileBytes: number; quotaBytes: number };
};
type ChatRoom = { id: number; name: string | null; isGroup: boolean; members: { id: number; name: string }[] };
type Person = { id: number; name: string; designation: string | null; department: string | null; used: number; files: number };

const MAX_FILE = 20 * 1024 * 1024;

function size(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const PREVIEW = /^(application\/pdf|image\/|text\/plain|video\/|audio\/)/;

/** Short coloured tag from the file extension (PDF, DWG, XLSX ...). */
function extTag(name: string) {
  const ext = (name.split(".").pop() ?? "").toUpperCase();
  if (!ext || ext === name.toUpperCase() || ext.length > 5) return { ext: "FILE", cls: "bg-[#F5F2EE] text-ink-secondary" };
  const cls =
    ext === "PDF" ? "bg-[#FEE2E2] text-[#B91C1C]"
    : ["XLS", "XLSX", "CSV"].includes(ext) ? "bg-[#DCFCE7] text-[#15803D]"
    : ["DOC", "DOCX", "TXT", "RTF"].includes(ext) ? "bg-[#DBEAFE] text-[#1D4ED8]"
    : ["DWG", "DXF"].includes(ext) ? "bg-[#EDE9FE] text-[#6D28D9]"
    : ["JPG", "JPEG", "PNG", "GIF", "WEBP", "HEIC"].includes(ext) ? "bg-[#FFF1E6] text-[#C2410C]"
    : "bg-[#F5F2EE] text-ink-secondary";
  return { ext, cls };
}

/** XHR upload so we can show progress. Retries once after refreshing an expired token. */
function uploadWithProgress(form: FormData, onProgress: (pct: number) => void): Promise<unknown> {
  const send = () =>
    new Promise<{ status: number; body: any }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/drive/files");
      const t = localStorage.getItem("accessToken");
      if (t) xhr.setRequestHeader("Authorization", `Bearer ${t}`);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let body: any = null;
        try { body = JSON.parse(xhr.responseText); } catch { /* not json */ }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new Error("Upload failed. Check your internet and try again."));
      xhr.send(form);
    });
  return send().then(async (r) => {
    if (r.status === 401) {
      await authFetch("/drive/people"); // refreshes the access token
      r = await send();
    }
    if (r.status === 413) throw new Error(r.body?.message && r.body.message !== "File too large" ? r.body.message : "Each file must be 20 MB or smaller.");
    if (r.status < 200 || r.status >= 300) throw new Error(r.body?.message ?? "Upload failed");
    return r.body;
  });
}

export default function FilesPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [me, setMe] = useState<number | null>(null);
  const [ownerId, setOwnerId] = useState<number | null>(null);
  const [folderId, setFolderId] = useState<number | null>(null);
  const [data, setData] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dialog, setDialog] = useState<{ kind: "newFolder" | "renameFolder" | "renameFile"; id?: number; value: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiJson<Person[]>("/drive/people")
      .then((p) => { setPeople(p); if (p[0]) { setMe(p[0].id); setOwnerId(p[0].id); } })
      .catch((e) => toast.error(e.message));
  }, []);

  const load = useCallback(async () => {
    if (ownerId == null) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ ownerId: String(ownerId), ...(folderId ? { folderId: String(folderId) } : {}) });
      setData(await apiJson<Listing>(`/drive?${qs}`));
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setLoading(false); }
  }, [ownerId, folderId]);
  useEffect(() => { load(); }, [load]);

  const isMine = ownerId === me;
  const ownerLabel = isMine ? "My files" : `${data?.owner.name ?? "…"}'s files`;
  const query = q.trim().toLowerCase();
  const folders = useMemo(() => (data?.folders ?? []).filter((f) => f.name.toLowerCase().includes(query)), [data, query]);
  const files = useMemo(() => (data?.files ?? []).filter((f) => f.name.toLowerCase().includes(query)), [data, query]);
  const pct = data ? Math.min(100, (data.usage.used / data.usage.limit) * 100) : 0;

  const groupedPeople = useMemo(() => {
    const g = new Map<string, Person[]>();
    for (const p of people) {
      if (p.id === me) continue;
      const k = p.department ?? "No department";
      g.set(k, [...(g.get(k) ?? []), p]);
    }
    return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [people, me]);

  async function uploadFiles(list: FileList | File[]) {
    const arr = Array.from(list);
    if (!arr.length || ownerId == null) return;
    const big = arr.find((f) => f.size > MAX_FILE);
    if (big) { toast.error(`"${big.name}" is larger than 20 MB.`); return; }
    if (arr.length > 20) { toast.error("Upload up to 20 files at a time."); return; }
    const form = new FormData();
    form.append("ownerId", String(ownerId));
    if (folderId) form.append("folderId", String(folderId));
    arr.forEach((f) => form.append("files", f, f.name));
    setProgress(0);
    try {
      await uploadWithProgress(form, setProgress);
      toast.success(arr.length === 1 ? `"${arr[0].name}" uploaded` : `${arr.length} files uploaded`);
      await load();
    } catch (e) { toast.error((e as Error).message); }
    finally {
      setProgress(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function openFile(f: DFile, download = false) {
    try {
      const inline = !download && PREVIEW.test(f.mime);
      const res = await authFetch(`/drive/files/${f.id}/download${inline ? "?inline=1" : ""}`);
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? "Could not open the file");
      const url = URL.createObjectURL(await res.blob());
      if (inline) window.open(url, "_blank", "noopener");
      else {
        const a = document.createElement("a");
        a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { toast.error((e as Error).message); }
  }

  async function saveDialog() {
    if (!dialog) return;
    const name = dialog.value.trim();
    if (!name) { toast.error("Enter a name"); return; }
    try {
      if (dialog.kind === "newFolder") {
        await apiJson("/drive/folders", { method: "POST", body: JSON.stringify({ name, ownerId, parentId: folderId }) });
        toast.success(`Folder "${name}" created`);
      } else if (dialog.kind === "renameFolder") {
        await apiJson(`/drive/folders/${dialog.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
        toast.success("Folder renamed");
      } else {
        await apiJson(`/drive/files/${dialog.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
        toast.success("File renamed");
      }
      setDialog(null);
      await load();
    } catch (e) { toast.error((e as Error).message); }
  }

  async function removeFolder(f: Folder) {
    if (!confirm(`Delete the folder "${f.name}" and everything inside it? This cannot be undone.`)) return;
    try { await apiJson(`/drive/folders/${f.id}`, { method: "DELETE" }); toast.success("Folder deleted"); await load(); }
    catch (e) { toast.error((e as Error).message); }
  }

  async function removeFile(f: DFile) {
    if (!confirm(`Delete "${f.name}"? This cannot be undone.`)) return;
    try { await apiJson(`/drive/files/${f.id}`, { method: "DELETE" }); toast.success("File deleted"); await load(); }
    catch (e) { toast.error((e as Error).message); }
  }

  // Share a file into chats / groups
  const [shareFile, setShareFile] = useState<DFile | null>(null);
  const [chats, setChats] = useState<ChatRoom[]>([]);
  const [chatQ, setChatQ] = useState("");
  const [people2, setPeople2] = useState<{ id: number; name: string; designation: string | null }[]>([]);
  const [picked, setPicked] = useState<string[]>([]); // "r:<roomId>" existing chat, "u:<userId>" someone new
  const [note, setNote] = useState("");
  const [sharing, setSharing] = useState(false);
  async function openShare(f: DFile) {
    setShareFile(f); setPicked([]); setNote(""); setChatQ("");
    try {
      const [rooms, contacts] = await Promise.all([
        apiJson<ChatRoom[]>("/chat/rooms"),
        apiJson<{ id: number; name: string; designation: string | null }[]>("/chat/contacts").catch(() => []),
      ]);
      setChats(rooms ?? []); setPeople2(contacts ?? []);
    } catch (e) { toast.error((e as Error).message); }
  }
  const chatName = (r: ChatRoom) => (r.isGroup ? r.name ?? "Group" : r.members.find((m) => m.id !== me)?.name ?? r.name ?? "Chat");
  async function doShare() {
    if (!shareFile || !picked.length) return;
    setSharing(true);
    const results = await Promise.allSettled(picked.map(async (key) => {
      let roomId = Number(key.slice(2));
      if (key.startsWith("u:")) {
        // Someone I have no chat with yet: open (or reuse) a direct chat first.
        roomId = (await apiJson<{ id: number }>("/chat/dm", { method: "POST", body: JSON.stringify({ userId: roomId }) })).id;
      }
      return apiJson(`/chat/rooms/${roomId}/share-drive-file`, { method: "POST", body: JSON.stringify({ fileId: shareFile.id, message: note.trim() || undefined }) });
    }));
    setSharing(false);
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const bad = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (ok) toast.success(`Shared in ${ok} chat${ok === 1 ? "" : "s"}`);
    if (bad) toast.error((bad.reason as Error).message);
    if (!bad) setShareFile(null);
  }
  const cq = chatQ.trim().toLowerCase();
  const shownChats = chats.filter((r) => chatName(r).toLowerCase().includes(cq));
  // People I have no direct chat with yet (only when searching, so the list stays short).
  const haveDm = new Set(chats.filter((r) => !r.isGroup).flatMap((r) => r.members.map((m) => m.id)));
  const newPeople = cq ? people2.filter((u) => u.id !== me && !haveDm.has(u.id) && u.name.toLowerCase().includes(cq)).slice(0, 8) : [];
  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((x) => x !== key) : [...p, key]));

  const rowBtn = "min-h-[36px] rounded-[8px] px-2.5 text-sm font-semibold text-ink-secondary hover:bg-surface hover:text-ink";

  return (
    <div className="space-y-5">
      <PageTitle title="My Files" subtitle="Keep your work files here instead of carrying them on a pen drive.">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BTN_OUTLINE} onClick={() => setDialog({ kind: "newFolder", value: "" })}>
            <FolderIcon size={18} /> New folder
          </button>
          <button type="button" className={BTN_PRIMARY} onClick={() => fileInput.current?.click()} disabled={progress !== null}>
            <UploadIcon size={18} /> {progress !== null ? `Uploading ${progress}%` : "Upload files"}
          </button>
          <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => e.target.files && uploadFiles(e.target.files)} />
        </div>
      </PageTitle>

      {/* Whose files (HOD: own department, Admin: everyone) */}
      {people.length > 1 && (
        <div className={`${CARD} flex flex-col gap-2 p-4 sm:flex-row sm:items-center`}>
          <label htmlFor="owner" className="text-base font-semibold text-ink">Viewing</label>
          <select
            id="owner"
            value={ownerId ?? ""}
            onChange={(e) => { setOwnerId(Number(e.target.value)); setFolderId(null); setQ(""); }}
            className={`${INPUT} sm:max-w-[420px]`}
          >
            {me != null && <option value={me}>My files</option>}
            {groupedPeople.map(([dept, list]) => (
              <optgroup key={dept} label={dept}>
                {list.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.designation ? ` · ${p.designation}` : ""}{p.files ? ` (${p.files} files)` : ""}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}

      <div className={`${CARD} overflow-hidden`}>
        {/* Breadcrumb + search + usage */}
        <div className="flex flex-col gap-3 border-b border-divider px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <nav aria-label="Folder path" className="flex min-w-0 flex-wrap items-center gap-1 text-base">
            <button type="button" onClick={() => setFolderId(null)} className={`rounded px-1 font-semibold ${data?.breadcrumb.length ? "text-brand-600 hover:underline" : "text-ink"}`}>
              {ownerLabel}
            </button>
            {data?.breadcrumb.map((c, i) => (
              <span key={c.id} className="flex items-center gap-1">
                <span className="text-ink-muted" aria-hidden>›</span>
                <button
                  type="button"
                  onClick={() => setFolderId(c.id)}
                  className={`max-w-[200px] truncate rounded px-1 font-semibold ${i === data.breadcrumb.length - 1 ? "text-ink" : "text-brand-600 hover:underline"}`}
                >
                  {c.name}
                </button>
              </span>
            ))}
          </nav>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in this folder" aria-label="Search files" className={`${INPUT} sm:max-w-[260px]`} />
        </div>

        {data && (
          <div className="border-b border-divider px-4 py-2.5">
            <div className="flex items-center justify-between text-sm text-ink-muted">
              <span>{size(data.usage.used)} of 1 GB used</span>
              <span>Max 20 MB per file</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EFEAE3]">
              <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : "bg-brand"}`} style={{ width: `${Math.max(pct, data.usage.used ? 1 : 0)}%` }} />
            </div>
          </div>
        )}

        {/* List + drop zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files); }}
          className={`relative min-h-[240px] ${dragging ? "bg-brand-light" : ""}`}
        >
          {dragging && (
            <div className="pointer-events-none absolute inset-3 z-10 grid place-items-center rounded-[12px] border-2 border-dashed border-brand text-base font-bold text-brand-600">
              Drop files to upload
            </div>
          )}
          {progress !== null && (
            <div className="h-1 bg-[#EFEAE3]"><div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} /></div>
          )}

          {loading && !data ? (
            <p className="p-6 text-ink-muted">Loading…</p>
          ) : !folders.length && !files.length ? (
            <div className="p-6">
              <Empty
                title={query ? "Nothing matches your search" : "This folder is empty"}
                hint={query ? undefined : "Click Upload files, or drag files here. Any file type, up to 20 MB each."}
              />
            </div>
          ) : (
            <ul className="divide-y divide-divider">
              {data?.folder && (
                <li>
                  <button type="button" onClick={() => setFolderId(data.folder!.parentId)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-base text-ink-secondary hover:bg-surface">
                    <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#F5F2EE]" aria-hidden>↩</span>
                    Back
                  </button>
                </li>
              )}
              {folders.map((f) => (
                <li key={`d${f.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface">
                  <button type="button" onClick={() => { setFolderId(f.id); setQ(""); }} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[#FFF1E6] text-brand" aria-hidden><FolderIcon size={22} /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-base font-semibold text-ink">{f.name}</span>
                      <span className="block text-sm text-ink-muted">{f.items} item{f.items === 1 ? "" : "s"} · {when(f.updatedAt)}</span>
                    </span>
                  </button>
                  <button type="button" className={rowBtn} onClick={() => setDialog({ kind: "renameFolder", id: f.id, value: f.name })}>Rename</button>
                  <button type="button" className={`${rowBtn} hover:text-danger`} onClick={() => removeFolder(f)}>Delete</button>
                </li>
              ))}
              {files.map((f) => {
                const t = extTag(f.name);
                return (
                  <li key={`f${f.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface">
                    <button type="button" onClick={() => openFile(f)} className="flex min-w-0 flex-1 items-center gap-3 text-left" title={PREVIEW.test(f.mime) ? "Open" : "Download"}>
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-[11px] font-bold ${t.cls}`} aria-hidden>
                        {t.ext === "FILE" ? <FileIcon size={20} /> : t.ext}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold text-ink">{f.name}</span>
                        <span className="block text-sm text-ink-muted">{size(f.size)} · {when(f.updatedAt)}</span>
                      </span>
                    </button>
                    {isMine && <button type="button" className={rowBtn} onClick={() => openShare(f)}>Share</button>}
                    <button type="button" className={`${rowBtn} hover:text-danger`} onClick={() => removeFile(f)}>Delete</button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <Modal
        open={!!shareFile}
        onClose={() => !sharing && setShareFile(null)}
        title="Share file"
        footer={
          <>
            <button type="button" className={BTN_OUTLINE} onClick={() => setShareFile(null)} disabled={sharing}>Cancel</button>
            <button type="button" className={BTN_PRIMARY} onClick={doShare} disabled={sharing || !picked.length}>{sharing ? "Sending…" : picked.length ? `Send to ${picked.length}` : "Send"}</button>
          </>
        }
      >
        <p className="mb-3 truncate text-base text-ink-secondary">{shareFile?.name}</p>
        <input className={INPUT} placeholder="Search chats, groups or any employee…" value={chatQ} onChange={(e) => setChatQ(e.target.value)} aria-label="Search chats" />
        <ul className="mt-3 max-h-64 overflow-y-auto rounded-[12px] border border-line">
          {shownChats.map((r) => (
            <li key={r.id} className="border-b border-divider last:border-b-0">
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-surface">
                <input type="checkbox" className="h-4 w-4 accent-[#C2410C]" checked={picked.includes(`r:${r.id}`)} onChange={() => toggle(`r:${r.id}`)} />
                <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{chatName(r)}</span>
                <span className="text-sm text-ink-muted">{r.isGroup ? "Group" : "Direct"}</span>
              </label>
            </li>
          ))}
          {newPeople.map((u) => (
            <li key={`u${u.id}`} className="border-b border-divider last:border-b-0">
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-surface">
                <input type="checkbox" className="h-4 w-4 accent-[#C2410C]" checked={picked.includes(`u:${u.id}`)} onChange={() => toggle(`u:${u.id}`)} />
                <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink">{u.name}</span>
                <span className="truncate text-sm text-ink-muted">{u.designation ?? "New chat"}</span>
              </label>
            </li>
          ))}
          {!shownChats.length && !newPeople.length && <li className="px-3 py-4 text-base text-ink-muted">{cq ? "No one found with that name." : "No chats yet. Type a name above to find someone."}</li>}
        </ul>
        <input className={`${INPUT} mt-3`} placeholder="Add a message (optional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} aria-label="Message" />
      </Modal>

      <Modal
        open={!!dialog}
        onClose={() => setDialog(null)}
        title={dialog?.kind === "newFolder" ? "New folder" : dialog?.kind === "renameFolder" ? "Rename folder" : "Rename file"}
        footer={
          <>
            <button type="button" className={BTN_OUTLINE} onClick={() => setDialog(null)}>Cancel</button>
            <button type="button" className={BTN_PRIMARY} onClick={saveDialog}>{dialog?.kind === "newFolder" ? "Create" : "Save"}</button>
          </>
        }
      >
        <label htmlFor="drive-name" className="mb-2 block text-base font-semibold">Name</label>
        <input
          id="drive-name"
          autoFocus
          className={INPUT}
          value={dialog?.value ?? ""}
          maxLength={200}
          onChange={(e) => setDialog((d) => (d ? { ...d, value: e.target.value } : d))}
          onKeyDown={(e) => e.key === "Enter" && saveDialog()}
        />
      </Modal>
    </div>
  );
}
