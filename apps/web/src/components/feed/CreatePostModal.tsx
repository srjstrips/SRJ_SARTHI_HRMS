"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import {
  MAX_CAPTION, MAX_PHOTOS, MAX_PHOTO_MB, MAX_REEL_SECONDS, MAX_VIDEO_MB, PRIVILEGED, ROLE_LABEL,
  sendPost, type Me, type Media, type Post, type PostDetail, type PostType, type Visibility,
} from "./lib";
import { Avatar, ClockIcon, CloseIcon, ImageIcon, PlayIcon, ReelIcon, ShieldIcon, Toggle, VideoIcon } from "./bits";

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");

type Item =
  | { key: string; kind: "existing"; media: Media }
  | { key: string; kind: "new"; file: File; url: string };

const TYPES: { v: PostType; label: string }[] = [
  { v: "text", label: "Text" },
  { v: "photo", label: "Photo" },
  { v: "video", label: "Video" },
  { v: "reel", label: "Reel" },
];
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm";

const isVideoItem = (it: Item) => (it.kind === "existing" ? it.media.kind === "video" : it.file.type.startsWith("video/"));
const itemUrl = (it: Item) => (it.kind === "existing" ? it.media.url : it.url);

function toDateInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function videoDuration(file: File) {
  return new Promise<number>((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(v.duration); };
    v.onerror = () => { URL.revokeObjectURL(url); resolve(NaN); };
    v.src = url;
  });
}

export function CreatePostModal({
  me,
  departments,
  initialType,
  editing,
  onClose,
  onSaved,
}: {
  me: Me;
  departments: { id: number; name: string }[];
  initialType: PostType;
  editing: Post | null;
  onClose: () => void;
  onSaved: (post: PostDetail, wasDraft: boolean) => void;
}) {
  const privileged = PRIVILEGED.includes(me.role);
  const editingPublished = editing?.status === "published";

  const [type, setType] = useState<PostType>(editing?.type ?? initialType);
  const [items, setItems] = useState<Item[]>(
    () => editing?.attachments.map((m) => ({ key: `e${m.id}`, kind: "existing" as const, media: m })) ?? [],
  );
  const [removed, setRemoved] = useState<number[]>([]);
  const [selected, setSelected] = useState(0);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [content, setContent] = useState(editing?.content ?? "");
  const [visibility, setVisibility] = useState<Visibility>(
    editing?.visibility ?? (me.departmentId ? "my_department" : "all"),
  );
  const [deptIds, setDeptIds] = useState<number[]>(editing?.visibility === "custom" ? editing.targetDeptIds : []);
  const [roles, setRoles] = useState<string[]>(editing?.targetRoles ?? []);
  const [isOfficial, setOfficial] = useState(editing?.isOfficial ?? false);
  const [isPinned, setPinned] = useState(editing?.isPinned ?? false);
  const [expiresOn, setExpiresOn] = useState(toDateInput(editing?.expiresAt ?? null));
  const [busy, setBusy] = useState<null | "draft" | "post">(null);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Free preview URLs when the modal closes.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((it) => it.kind === "new" && URL.revokeObjectURL(it.url)), []);

  // Close on Escape (unless uploading).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const isMediaType = type !== "text";
  const wantsVideo = type === "video" || type === "reel";
  const maxItems = wantsVideo ? 1 : MAX_PHOTOS;
  const today = useMemo(() => toDateInput(new Date().toISOString()), []);

  function dropItems(keep: (it: Item) => boolean) {
    setItems((cur) => {
      const gone = cur.filter((it) => !keep(it));
      gone.forEach((it) => {
        if (it.kind === "new") URL.revokeObjectURL(it.url);
        else setRemoved((r) => (r.includes(it.media.id) ? r : [...r, it.media.id]));
      });
      return cur.filter(keep);
    });
    setSelected(0);
  }

  function changeType(t: PostType) {
    if (t === type) return;
    if (editingPublished && (t === "text") !== (type === "text")) {
      toast.error("A published post can't switch between text and media. Create a new post instead.");
      return;
    }
    const nextVideo = t === "video" || t === "reel";
    if (t === "text") dropItems(() => false);
    else if (nextVideo) dropItems((it) => isVideoItem(it));
    else dropItems((it) => !isVideoItem(it));
    setType(t);
  }

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length) return;
    if (!isMediaType) {
      toast.error("Pick Photo, Video or Reel to add media");
      return;
    }
    const accepted: Item[] = [];
    for (const f of files) {
      if (wantsVideo) {
        if (!/^video\/(mp4|quicktime|webm)$/.test(f.type)) { toast.error(`${f.name}: only MP4, MOV or WebM videos`); continue; }
        if (f.size > MAX_VIDEO_MB * 1024 * 1024) { toast.error(`${f.name}: video is larger than ${MAX_VIDEO_MB} MB`); continue; }
        if (type === "reel") {
          const d = await videoDuration(f);
          if (Number.isFinite(d) && d > MAX_REEL_SECONDS + 0.5) {
            toast.error(`Reels can be up to ${MAX_REEL_SECONDS} seconds. This one is ${Math.round(d)} s — post it as a Video instead.`);
            continue;
          }
        }
      } else {
        if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast.error(`${f.name}: only JPG, PNG or WebP photos`); continue; }
        if (f.size > MAX_PHOTO_MB * 1024 * 1024) { toast.error(`${f.name}: photo is larger than ${MAX_PHOTO_MB} MB`); continue; }
      }
      accepted.push({ key: `n${Date.now()}-${Math.random()}`, kind: "new", file: f, url: URL.createObjectURL(f) });
    }
    if (!accepted.length) return;

    if (wantsVideo) {
      // One video per post: the new one replaces the old one.
      dropItems(() => false);
      setItems([accepted[0]]);
      return;
    }
    setItems((cur) => {
      const room = maxItems - cur.length;
      if (accepted.length > room) toast.error(`Up to ${MAX_PHOTOS} photos per post`);
      accepted.slice(room).forEach((it) => it.kind === "new" && URL.revokeObjectURL(it.url));
      return [...cur, ...accepted.slice(0, Math.max(0, room))];
    });
  }

  function removeAt(i: number) {
    const it = items[i];
    dropItems((x) => x.key !== it.key);
  }

  function move(from: number, to: number) {
    if (from === to) return;
    setItems((cur) => {
      const next = [...cur];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return next;
    });
    setSelected(to);
  }

  async function submit(asDraft: boolean) {
    if (busy) return;
    const caption = content.trim();
    if (!asDraft) {
      if (type === "text" && !caption && !title.trim()) return toast.error("Write something before posting");
      if (type === "photo" && !items.length) return toast.error("Add at least one photo");
      if (wantsVideo && !items.length) return toast.error("Add a video");
    }
    if (visibility === "custom" && !deptIds.length && !roles.length) {
      return toast.error("Pick at least one department or role");
    }
    if (privileged && expiresOn && expiresOn < today) return toast.error("Expiry date must be today or later");

    const fd = new FormData();
    fd.append("type", type);
    fd.append("title", title.trim());
    fd.append("content", caption);
    fd.append("visibility", visibility);
    fd.append("targetDeptIds", JSON.stringify(visibility === "custom" ? deptIds : []));
    fd.append("targetRoles", JSON.stringify(visibility === "custom" ? roles : []));
    if (privileged) {
      fd.append("isOfficial", String(isOfficial));
      fd.append("isPinned", String(isPinned));
      fd.append("expiresAt", expiresOn);
    }
    if (!editingPublished) fd.append("status", asDraft ? "draft" : "published");

    const existingOrder = items.filter((it) => it.kind === "existing").map((it) => (it as { media: Media }).media.id);
    const newItems = items.filter((it): it is Extract<Item, { kind: "new" }> => it.kind === "new");
    newItems.forEach((it) => fd.append("files", it.file, it.file.name));
    if (editing) {
      fd.append("removeAttachmentIds", JSON.stringify(removed));
      fd.append("attachmentOrder", JSON.stringify(existingOrder));
    }

    setBusy(asDraft ? "draft" : "post");
    setProgress(0);
    try {
      let saved = await sendPost(
        editing ? "PATCH" : "POST",
        editing ? `/notices/${editing.id}` : "/notices",
        fd,
        newItems.length ? setProgress : undefined,
      );

      // The server appends new files after the kept ones; fix the order if the user put a new one earlier.
      if (newItems.length && items.length > 1) {
        const keptIds = new Set(existingOrder);
        const newIds = saved.attachments.filter((a) => !keptIds.has(a.id)).sort((a, b) => a.sortOrder - b.sortOrder).map((a) => a.id);
        let n = 0;
        const wanted = items.map((it) => (it.kind === "existing" ? it.media.id : newIds[n++])).filter(Boolean) as number[];
        const actual = saved.attachments.map((a) => a.id);
        if (wanted.join() !== actual.join()) {
          const fix = new FormData();
          fix.append("attachmentOrder", JSON.stringify(wanted));
          saved = await sendPost("PATCH", `/notices/${saved.id}`, fix);
        }
      }

      onSaved(saved, asDraft);
      toast.success(asDraft ? "Draft saved" : editingPublished ? "Post updated" : "Posted");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const deptLabel = me.department?.name ?? "Your department";
  const current = items[selected] ?? items[0];

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => !busy && onClose()}>
      <div
        className="flex h-full w-full max-w-[1080px] flex-col overflow-hidden bg-card sm:h-auto sm:max-h-[92vh] sm:rounded-2xl sm:border sm:border-line sm:shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* title bar */}
        <div className="relative flex items-center justify-center border-b border-line px-4 py-3.5">
          <button
            type="button"
            aria-label="Close"
            disabled={!!busy}
            onClick={onClose}
            className="absolute left-3 flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink hover:bg-sidebar disabled:opacity-50"
          >
            <CloseIcon size={16} />
          </button>
          <h2 className="font-heading text-[1.125rem] font-semibold text-ink">
            {editing ? (editing.status === "draft" ? "Edit draft" : "Edit post") : "Create new post"}
          </h2>
        </div>

        <div className={cx("flex min-h-0 flex-1 flex-col overflow-y-auto", isMediaType && "md:flex-row md:overflow-hidden")}>
          {/* ── media side ── */}
          {isMediaType && (
            <div className="border-b border-line p-4 md:w-[46%] md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:p-6">
              <input
                ref={fileInput}
                type="file"
                hidden
                multiple={!wantsVideo}
                accept={wantsVideo ? VIDEO_ACCEPT : PHOTO_ACCEPT}
                onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }}
              />
              {current ? (
                <div
                  className={cx(
                    "relative mx-auto overflow-hidden rounded-xl bg-[#0f1115]",
                    type === "reel" ? "aspect-[9/16] max-h-[60vh]" : type === "video" ? "aspect-video" : "aspect-[4/5]",
                  )}
                >
                  {isVideoItem(current) ? (
                    <video src={itemUrl(current)} controls playsInline className="h-full w-full object-contain" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={itemUrl(current)} alt="" className="h-full w-full object-contain" />
                  )}
                </div>
              ) : (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
                  className={cx(
                    "mx-auto flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 text-center transition-colors",
                    type === "reel" ? "aspect-[9/16] max-h-[60vh]" : "aspect-[4/5]",
                    dragOver ? "border-brand bg-brand-light" : "border-line bg-sidebar/40",
                  )}
                >
                  <span className="text-brand">
                    {type === "photo" ? <ImageIcon size={40} /> : type === "reel" ? <ReelIcon size={40} /> : <VideoIcon size={40} />}
                  </span>
                  <div className="text-[1.125rem] font-semibold text-ink">
                    {type === "photo" ? "Drag photos here" : type === "reel" ? "Drag a reel here" : "Drag a video here"}
                  </div>
                  <div className="text-[1.125rem] text-ink-muted">
                    {type === "photo"
                      ? `Up to ${MAX_PHOTOS} photos · JPG or PNG · shown at 4:5`
                      : type === "reel"
                        ? `9:16 · up to ${MAX_REEL_SECONDS} s · max ${MAX_VIDEO_MB} MB`
                        : `MP4 or MOV · max ${MAX_VIDEO_MB} MB`}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    className="mt-2 rounded-lg border border-brand px-4 py-2 text-[1.125rem] font-semibold text-brand hover:bg-brand-light"
                  >
                    Choose from computer
                  </button>
                </div>
              )}

              {items.length > 0 && (
                <>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {items.map((it, i) => (
                      <div
                        key={it.key}
                        draggable={items.length > 1}
                        onDragStart={() => { dragFrom.current = i; }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragFrom.current !== null) move(dragFrom.current, i);
                          dragFrom.current = null;
                        }}
                        onClick={() => setSelected(i)}
                        className={cx(
                          "group relative h-[72px] w-[72px] cursor-pointer overflow-hidden rounded-lg border-2 bg-[#0f1115]",
                          i === selected ? "border-brand" : "border-line",
                        )}
                      >
                        {isVideoItem(it) ? (
                          <>
                            <video src={`${itemUrl(it)}#t=0.1`} muted preload="metadata" className="h-full w-full object-cover" />
                            <span className="absolute inset-0 flex items-center justify-center text-white"><PlayIcon size={18} /></span>
                          </>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={itemUrl(it)} alt="" className="h-full w-full object-cover" draggable={false} />
                        )}
                        {!wantsVideo && (
                          <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-black/60 text-[1.125rem] font-semibold text-white">
                            {i + 1}
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label="Remove"
                          onClick={(e) => { e.stopPropagation(); removeAt(i); }}
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <CloseIcon size={12} />
                        </button>
                      </div>
                    ))}
                    {items.length < maxItems && (
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        aria-label="Add more"
                        className="flex h-[72px] w-[72px] items-center justify-center rounded-lg border-2 border-dashed border-line text-[1.5rem] text-ink-muted hover:border-brand hover:text-brand"
                      >
                        +
                      </button>
                    )}
                    {wantsVideo && (
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        className="h-[72px] rounded-lg border border-line px-3 text-[1.125rem] font-medium text-ink-secondary hover:bg-sidebar"
                      >
                        Replace video
                      </button>
                    )}
                  </div>
                  {!wantsVideo && (
                    <p className="mt-2 text-[1.125rem] text-ink-muted">Drag thumbnails to reorder · first photo is the cover</p>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── details side ── */}
          <div className={cx("flex min-h-0 flex-1 flex-col", isMediaType && "md:overflow-y-auto")}>
            <div className={cx("space-y-5 p-4 md:p-6", !isMediaType && "mx-auto w-full max-w-[620px]")}>
              <div className="flex items-center gap-3">
                <Avatar name={me.name} size={42} />
                <div>
                  <div className="text-[1.125rem] font-semibold text-ink">{me.name}</div>
                  <div className="text-[1.125rem] text-ink-muted">
                    {[ROLE_LABEL[me.role] ?? me.role, me.department?.name].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>

              <section>
                <Label>Post type</Label>
                <div className="grid grid-cols-4 overflow-hidden rounded-lg border border-line">
                  {TYPES.map((t, i) => (
                    <button
                      key={t.v}
                      type="button"
                      onClick={() => changeType(t.v)}
                      className={cx(
                        "py-2.5 text-[1.125rem] font-medium transition-colors",
                        i > 0 && "border-l border-line",
                        type === t.v ? "bg-brand text-white" : "text-ink-secondary hover:bg-sidebar",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </section>

              {(type === "text" || isOfficial) && (
                <section>
                  <Label>Title <span className="font-normal normal-case text-ink-muted">(optional)</span></Label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. Plant shutdown on Sunday"
                    className="h-11 w-full rounded-lg border border-line bg-white px-3 text-[1.125rem] text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </section>
              )}

              <section>
                <Label>{type === "text" ? "Text" : "Caption"}</Label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value.slice(0, MAX_CAPTION))}
                  rows={type === "text" ? 6 : 4}
                  placeholder={type === "text" ? "Share an update with your team…" : "Write a caption… use @ to mention and # to tag"}
                  className="w-full resize-y rounded-lg border border-line bg-white px-3 py-2.5 text-[1.125rem] text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <div className="mt-1 text-right text-[1.125rem] text-ink-muted">
                  {content.length.toLocaleString("en-IN")} / {MAX_CAPTION.toLocaleString("en-IN")}
                </div>
              </section>

              <section>
                <Label>Who can see this</Label>
                <div className="space-y-2">
                  <Radio
                    checked={visibility === "all"}
                    onSelect={() => setVisibility("all")}
                    title="All employees"
                    hint="Everyone in the company"
                  />
                  <Radio
                    checked={visibility === "my_department"}
                    disabled={!me.departmentId}
                    onSelect={() => setVisibility("my_department")}
                    title="My department"
                    hint={me.departmentId ? deptLabel : "You are not in a department yet"}
                  />
                  <Radio
                    checked={visibility === "custom"}
                    onSelect={() => setVisibility("custom")}
                    title="Choose departments or roles"
                    hint={
                      visibility === "custom" && (deptIds.length || roles.length)
                        ? `${deptIds.length} department${deptIds.length === 1 ? "" : "s"} · ${roles.length} role${roles.length === 1 ? "" : "s"}`
                        : "Pick departments or roles"
                    }
                  />
                  {visibility === "custom" && (
                    <div className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1.5 text-[1.125rem] font-semibold text-ink-secondary">Departments</div>
                        <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                          {departments.length === 0 && <div className="text-[1.125rem] text-ink-muted">No departments</div>}
                          {departments.map((d) => (
                            <Check
                              key={d.id}
                              checked={deptIds.includes(d.id)}
                              onChange={(v) => setDeptIds((cur) => (v ? [...cur, d.id] : cur.filter((x) => x !== d.id)))}
                              label={d.name}
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="mb-1.5 text-[1.125rem] font-semibold text-ink-secondary">Roles</div>
                        <div className="space-y-1">
                          {Object.entries(ROLE_LABEL).map(([v, l]) => (
                            <Check
                              key={v}
                              checked={roles.includes(v)}
                              onChange={(on) => setRoles((cur) => (on ? [...cur, v] : cur.filter((x) => x !== v)))}
                              label={l}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-[1.125rem] text-ink-muted sm:col-span-2">
                        Anyone in a ticked department <b>or</b> with a ticked role can see the post.
                      </p>
                    </div>
                  )}
                </div>
              </section>

              {privileged && (
                <section className="space-y-4 rounded-xl border border-dashed border-brand/40 bg-brand-light/40 p-4">
                  <div className="flex items-center gap-1.5 text-[1.125rem] font-semibold uppercase tracking-wide text-brand">
                    <ShieldIcon size={14} /> HR &amp; HOD only
                  </div>
                  <ToggleRow title="Mark as official notice" hint="Adds the Official badge and notifies everyone who can see it" on={isOfficial} onChange={setOfficial} />
                  <ToggleRow title="Pin to top of feed" hint="Stays first until it expires" on={isPinned} onChange={setPinned} />
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[1.125rem] font-medium text-ink">Expires on</div>
                      <div className="text-[1.125rem] text-ink-muted">Post leaves the feed after this date</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={expiresOn}
                        min={today}
                        onChange={(e) => setExpiresOn(e.target.value)}
                        className="h-10 rounded-lg border border-line bg-white px-2 text-[1.125rem] text-ink focus:border-brand focus:outline-none"
                      />
                      {expiresOn && (
                        <button type="button" onClick={() => setExpiresOn("")} aria-label="Clear date" className="text-ink-muted hover:text-ink">
                          <CloseIcon size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>

            {/* footer */}
            <div className="mt-auto border-t border-line bg-card p-4 md:px-6">
              {busy && progress > 0 && progress < 100 && (
                <div className="mb-3">
                  <div className="mb-1 flex justify-between text-[1.125rem] text-ink-secondary">
                    <span>Uploading…</span><span>{progress}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-divider">
                    <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}
              <p className="mb-3 flex items-start gap-2 text-[1.125rem] text-ink-muted">
                <ClockIcon size={14} className="mt-0.5 shrink-0" />
                {editingPublished
                  ? "Changes show up in the feed straight away."
                  : "Your post goes live straight away for the people you chose. Drafts are only visible to you."}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={onClose}
                  className="h-11 rounded-lg border border-line px-4 text-[1.125rem] font-medium text-ink hover:bg-sidebar disabled:opacity-50"
                >
                  Cancel
                </button>
                {!editingPublished && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => submit(true)}
                    className="h-11 rounded-lg border border-line px-4 text-[1.125rem] font-medium text-ink hover:bg-sidebar disabled:opacity-50"
                  >
                    {busy === "draft" ? "Saving…" : "Save draft"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => submit(false)}
                  className="h-11 rounded-lg bg-brand px-6 text-[1.125rem] font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  {busy === "post" ? (progress > 0 && progress < 100 ? "Uploading…" : "Posting…") : editingPublished ? "Save changes" : "Post"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-[1.125rem] font-semibold uppercase tracking-wide text-ink">{children}</div>;
}

function Radio({
  checked, onSelect, title, hint, disabled,
}: { checked: boolean; onSelect: () => void; title: string; hint: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={cx(
        "flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "border-brand bg-brand-light/50 ring-1 ring-brand" : "border-line hover:bg-sidebar",
      )}
    >
      <span className={cx("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", checked ? "border-brand" : "border-ink-muted")}>
        {checked && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
      </span>
      <span>
        <span className="block text-[1.125rem] font-medium text-ink">{title}</span>
        <span className="block text-[1.125rem] text-ink-muted">{hint}</span>
      </span>
    </button>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-[1.125rem] text-ink hover:bg-sidebar">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
      <span className="truncate">{label}</span>
    </label>
  );
}

function ToggleRow({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-[1.125rem] font-medium text-ink">{title}</div>
        <div className="text-[1.125rem] text-ink-muted">{hint}</div>
      </div>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  );
}
