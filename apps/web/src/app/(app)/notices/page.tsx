"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import { PlusIcon } from "@/components/icons";
import { feedApi, compact, type FeedTab, type Post, type PostType } from "@/components/feed/lib";
import { Avatar, ImageIcon, PlayIcon, ReelIcon, VideoIcon } from "@/components/feed/bits";
import { PostCard } from "@/components/feed/PostCard";
import { PostDetailView } from "@/components/feed/PostDetailView";
import { CreatePostModal } from "@/components/feed/CreatePostModal";
import { DetailOverlay, ViewersModal } from "@/components/feed/Overlays";
import { useFeedBasics } from "@/components/feed/useFeedBasics";

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");

const TABS: { v: FeedTab; label: string }[] = [
  { v: "all", label: "All" },
  { v: "official", label: "Official" },
  { v: "my_department", label: "My department" },
  { v: "reels", label: "Reels" },
  { v: "mine", label: "My posts" },
  { v: "drafts", label: "Drafts" },
];

const EMPTY: Record<FeedTab, string> = {
  all: "No posts yet. Be the first to share an update!",
  official: "No official notices right now.",
  my_department: "Nobody from your department has posted yet.",
  reels: "No reels yet. Share a short video with your team.",
  mine: "You haven't posted anything yet.",
  drafts: "No drafts. Use “Save draft” to finish a post later.",
};

// useSearchParams needs a Suspense boundary for the production build.
export default function AnnouncementsRoute() {
  return (
    <Suspense fallback={null}>
      <AnnouncementsPage />
    </Suspense>
  );
}

function AnnouncementsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const initialTab = (TABS.find((t) => t.v === params.get("tab"))?.v ?? "all") as FeedTab;

  const { me, departments, deptName } = useFeedBasics();
  const [tab, setTab] = useState<FeedTab>(initialTab);
  const [pinned, setPinned] = useState<Post[]>([]);
  const [items, setItems] = useState<Post[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reels, setReels] = useState<Post[]>([]);

  const [composer, setComposer] = useState<{ type: PostType; editing: Post | null } | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [openWide, setOpenWide] = useState(true);
  const [viewersOf, setViewersOf] = useState<Post | null>(null);
  const reqId = useRef(0);

  const load = useCallback(async (t: FeedTab) => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const page = await feedApi.feed(t);
      if (id !== reqId.current) return;
      setPinned(page.pinned);
      setItems(page.items);
      setCursor(page.nextCursor);
    } catch (e) {
      if (id === reqId.current) toast.error((e as Error).message);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(tab); }, [tab, load]);

  const loadReels = useCallback(() => {
    feedApi.feed("reels", null, 6).then((p) => setReels([...p.pinned, ...p.items].slice(0, 6))).catch(() => undefined);
  }, []);
  useEffect(() => { loadReels(); }, [loadReels]);

  // Deep link: /notices?post=123 opens that post.
  useEffect(() => {
    const p = Number(params.get("post"));
    if (p) { setOpenId(p); setOpenWide(true); }
  }, [params]);

  function changeTab(t: FeedTab) {
    setTab(t);
    const q = new URLSearchParams(params.toString());
    if (t === "all") q.delete("tab"); else q.set("tab", t);
    q.delete("post");
    router.replace(`/notices${q.toString() ? `?${q}` : ""}`, { scroll: false });
  }

  // Infinite scroll
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const id = reqId.current;
    try {
      const page = await feedApi.feed(tab, cursor);
      if (id !== reqId.current) return;
      setItems((cur) => [...cur, ...page.items.filter((p) => !cur.some((c) => c.id === p.id))]);
      setCursor(page.nextCursor);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore, tab]);
  useEffect(() => {
    if (!sentinel.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && loadMore(), { rootMargin: "600px" });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [loadMore]);

  const replace = useCallback((p: Post) => {
    const merge = (list: Post[]) => list.map((x) => (x.id === p.id ? { ...x, ...p } : x));
    setPinned(merge);
    setItems(merge);
    setReels(merge);
  }, []);

  async function remove(p: Post) {
    if (!confirm(p.status === "draft" ? "Delete this draft?" : "Delete this post? Its photos, likes and comments will be removed too.")) return;
    try {
      await feedApi.remove(p.id);
      const drop = (list: Post[]) => list.filter((x) => x.id !== p.id);
      setPinned(drop);
      setItems(drop);
      setReels(drop);
      if (openId === p.id) setOpenId(null);
      toast.success(p.status === "draft" ? "Draft deleted" : "Post deleted");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function saved(p: Post, asDraft: boolean) {
    const exists = [...pinned, ...items].some((x) => x.id === p.id);
    if (asDraft) {
      if (tab === "drafts") setItems((cur) => (exists ? cur.map((x) => (x.id === p.id ? p : x)) : [p, ...cur]));
      return;
    }
    if (tab === "drafts") {
      setItems((cur) => cur.filter((x) => x.id !== p.id)); // published: leaves the drafts tab
      return;
    }
    if (exists) replace(p);
    else if (p.isPinned && tab !== "mine") setPinned((cur) => [p, ...cur]);
    else setItems((cur) => [p, ...cur]);
    if (p.type === "reel") loadReels();
  }

  const actions = {
    me,
    deptName,
    onOpen: (p: Post) => { setOpenWide(p.type !== "text" && p.attachments.length > 0); setOpenId(p.id); },
    onChange: replace,
    onEdit: (p: Post) => { setOpenId(null); setComposer({ type: p.type, editing: p }); },
    onDelete: remove,
    onShowViewers: (p: Post) => setViewersOf(p),
  };

  const posts = [...pinned, ...items];

  return (
    <div className="mx-auto flex max-w-[1240px] gap-8">
      {/* ── main column ── */}
      <div className="min-w-0 flex-1 lg:max-w-[760px]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[1.6875rem] font-bold leading-tight text-ink sm:text-[2.25rem]">Notices</h1>
            <p className="mt-1.5 text-[1.125rem] text-ink-muted">News, photos and short videos from across the company.</p>
          </div>
          <button
            type="button"
            disabled={!me}
            onClick={() => setComposer({ type: "photo", editing: null })}
            className="inline-flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-[12px] bg-brand px-5 text-[1.125rem] font-bold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            <PlusIcon size={18} /> New post
          </button>
        </div>

        {/* tabs */}
        <div className="-mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {TABS.map((t) => (
            <button
              key={t.v}
              type="button"
              onClick={() => changeTab(t.v)}
              className={cx(
                "shrink-0 whitespace-nowrap rounded-full border-2 px-5 min-h-[48px] text-[1.125rem] font-bold transition-colors",
                tab === t.v ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:bg-brand-light",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* composer */}
        {me && tab !== "drafts" && (
          <div className="mt-5 rounded-[16px] border border-line bg-white p-5">
            <div className="flex items-center gap-3">
              <Avatar name={me.name} />
              <button
                type="button"
                onClick={() => setComposer({ type: "text", editing: null })}
                className="min-h-[56px] flex-1 truncate rounded-full border-2 border-[var(--input-border)] bg-white px-5 text-left text-[1.125rem] text-ink-muted hover:bg-brand-light"
              >
                Share an update, photo or reel with your team…
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 sm:pl-[52px]">
              {([
                { t: "photo", label: "Photo", icon: <ImageIcon size={16} /> },
                { t: "video", label: "Video", icon: <VideoIcon size={16} /> },
                { t: "reel", label: "Reel", icon: <ReelIcon size={16} /> },
              ] as const).map((b) => (
                <button
                  key={b.t}
                  type="button"
                  onClick={() => setComposer({ type: b.t, editing: null })}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-[12px] border-2 border-line bg-white px-4 text-[1.125rem] font-bold text-ink hover:border-brand hover:text-brand-600"
                >
                  <span className="text-brand">{b.icon}</span> {b.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* feed */}
        <div className="mt-5 space-y-5">
          {loading && posts.length === 0 && [0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-[16px] border border-line bg-white p-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-divider" />
                <div className="space-y-2"><div className="h-3 w-32 rounded bg-divider" /><div className="h-3 w-20 rounded bg-divider" /></div>
              </div>
              <div className="mt-4 aspect-[4/3] rounded bg-divider" />
            </div>
          ))}

          {!loading && posts.length === 0 && (
            <div className="rounded-[16px] border-2 border-dashed border-line bg-white px-6 py-14 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light text-brand">
                {tab === "reels" ? <ReelIcon size={22} /> : <ImageIcon size={22} />}
              </div>
              <p className="text-[1.1875rem] font-bold">{EMPTY[tab]}</p>
            </div>
          )}

          {posts.map((p) => <PostCard key={p.id} post={p} {...actions} />)}

          <div ref={sentinel} />
          {loadingMore && <p className="py-4 text-center text-[1.125rem] text-ink-muted">Loading more…</p>}
          {!loading && !cursor && posts.length > 3 && (
            <p className="py-4 text-center text-[1.125rem] text-ink-muted">You&apos;re all caught up</p>
          )}
        </div>
      </div>

      {/* ── right column ── */}
      <aside className="hidden w-[300px] shrink-0 lg:block">
        <div className="sticky top-0 space-y-5">
          <div className="rounded-[16px] border border-line bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[1.5rem] font-bold text-ink">Reels</h2>
              <button type="button" onClick={() => changeTab("reels")} className="min-h-[48px] inline-flex items-center text-[1.125rem] font-bold text-brand-600 hover:underline">
                See all
              </button>
            </div>
            {reels.length === 0 ? (
              <button
                type="button"
                onClick={() => setComposer({ type: "reel", editing: null })}
                className="w-full min-h-[56px] rounded-[12px] border-2 border-dashed border-line py-6 text-[1.125rem] text-ink-muted hover:border-brand hover:text-brand-600"
              >
                No reels yet — post the first one
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {reels.slice(0, 3).map((r) => {
                  const v = r.attachments.find((a) => a.kind === "video");
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => actions.onOpen(r)}
                      className="relative aspect-[9/16] overflow-hidden rounded-lg border border-line bg-[#0f1115]"
                    >
                      {v && <video src={`${v.url}#t=0.1`} muted preload="metadata" className="h-full w-full object-cover" />}
                      <span className="absolute inset-0 flex items-center justify-center text-white"><PlayIcon size={18} /></span>
                      <span className="absolute bottom-1 left-1.5 text-[1.125rem] font-semibold text-white drop-shadow">
                        {compact(r.viewCount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-[16px] border border-line bg-white p-5">
            <h2 className="mb-2 text-[1.5rem] font-bold text-ink">Posting guidelines</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[1.125rem] text-ink-secondary marker:text-brand">
              <li>Posts go live straight away — keep them respectful and work-related</li>
              <li>Only HR and HODs can mark a post official or pin it</li>
              <li>Up to 10 photos per post · reels up to 60 s · videos up to 100 MB</li>
            </ul>
          </div>
        </div>
      </aside>

      {/* ── overlays ── */}
      {openId !== null && (
        <DetailOverlay
          wide={openWide}
          onClose={() => {
            setOpenId(null);
            if (params.get("post")) {
              const q = new URLSearchParams(params.toString());
              q.delete("post");
              router.replace(`/notices${q.toString() ? `?${q}` : ""}`, { scroll: false });
            }
          }}
        >
          <PostDetailView
            postId={openId}
            me={me}
            deptName={deptName}
            layout="modal"
            onChange={replace}
            onEdit={actions.onEdit}
            onDelete={remove}
            onShowViewers={setViewersOf}
          />
        </DetailOverlay>
      )}

      {composer && me && (
        <CreatePostModal
          me={me}
          departments={departments}
          initialType={composer.type}
          editing={composer.editing}
          onClose={() => setComposer(null)}
          onSaved={saved}
        />
      )}

      {viewersOf && <ViewersModal post={viewersOf} onClose={() => setViewersOf(null)} />}
    </div>
  );
}
