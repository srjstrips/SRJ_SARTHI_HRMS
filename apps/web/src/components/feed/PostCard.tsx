"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import {
  audienceLabel, compact, feedApi, personLine, queueSeen, shortDate, timeAgo,
  type Me, type Post,
} from "./lib";
import {
  Avatar, Chip, ClockIcon, CommentIcon, EyeIcon, HeartIcon, MoreMenu, PeopleIcon, PinIcon, ReelIcon,
  RichText, ShieldIcon, VideoIcon,
} from "./bits";
import { MediaView } from "./MediaView";

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");

export interface PostActions {
  me: Me | null;
  deptName: (id: number) => string | undefined;
  onOpen: (post: Post) => void;
  onChange: (post: Post) => void;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  onShowViewers: (post: Post) => void;
}

/** Shared like button logic: optimistic toggle, roll back on error. */
export function useLike(post: Post, onChange: (p: Post) => void) {
  const busy = useRef(false);
  return async () => {
    if (busy.current) return;
    busy.current = true;
    const before = post;
    onChange({ ...post, likedByMe: !post.likedByMe, likeCount: post.likeCount + (post.likedByMe ? -1 : 1) });
    try {
      const r = await feedApi.like(post.id);
      onChange({ ...before, likedByMe: r.liked, likeCount: r.likeCount });
    } catch (e) {
      onChange(before);
      toast.error((e as Error).message);
    } finally {
      busy.current = false;
    }
  };
}

export function canSeeViewers(post: Post, me: Me | null) {
  return !!me && (post.author.id === me.id || ["super_admin", "director", "hr"].includes(me.role));
}

export function PostCard({ post, ...a }: { post: Post } & PostActions) {
  const ref = useRef<HTMLElement>(null);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const toggleLike = useLike(post, a.onChange);
  const isDraft = post.status === "draft";
  const hasMedia = post.attachments.length > 0 && post.type !== "text";
  const isVideo = post.type === "video" || post.type === "reel";

  // Count a view once the post has been at least half visible for a second.
  useEffect(() => {
    if (isDraft || post.seenByMe || post.author.id === a.me?.id || !ref.current) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.intersectionRatio >= 0.5) t ??= setTimeout(() => { queueSeen(post.id); io.disconnect(); }, 1000);
        else if (t) { clearTimeout(t); t = null; }
      },
      { threshold: [0, 0.5] },
    );
    io.observe(ref.current);
    return () => { io.disconnect(); if (t) clearTimeout(t); };
  }, [post.id, post.seenByMe, isDraft, a.me?.id, post.author.id]);

  async function sendComment() {
    const text = comment.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await feedApi.comment(post.id, text);
      setComment("");
      a.onChange({ ...post, commentCount: post.commentCount + 1 });
      toast.success("Comment posted");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const menu = [
    ...(post.canEdit ? [{ label: isDraft ? "Edit draft" : "Edit post", onClick: () => a.onEdit(post) }] : []),
    ...(!isDraft ? [{
      label: "Copy link",
      onClick: () => {
        navigator.clipboard?.writeText(`${window.location.origin}/notices/${post.id}`)
          .then(() => toast.success("Link copied"))
          .catch(() => toast.error("Could not copy the link"));
      },
    }] : []),
    ...(post.canDelete ? [{ label: isDraft ? "Delete draft" : "Delete post", danger: true, onClick: () => a.onDelete(post) }] : []),
  ];

  const pinned = post.isPinned && !isDraft;
  const showSeen = canSeeViewers(post, a.me);

  return (
    <article
      ref={ref}
      className={cx(
        "overflow-hidden rounded-[16px] border bg-white",
        pinned ? "border-brand/50 ring-1 ring-brand/20" : isDraft ? "border-dashed border-line" : "border-line",
      )}
    >
      {pinned && (
        <div className="flex items-center gap-1.5 border-b border-dashed border-brand/30 bg-brand-light px-4 py-2 text-[1.125rem] font-medium text-brand">
          <PinIcon size={14} />
          {post.expiresAt ? `Pinned to top until ${shortDate(post.expiresAt)}` : "Pinned to top"}
        </div>
      )}
      {isDraft && (
        <div className="flex items-center gap-1.5 border-b border-dashed border-line bg-sidebar px-4 py-2 text-[1.125rem] font-medium text-ink-secondary">
          <ClockIcon size={14} /> Draft · only you can see this · last saved {timeAgo(post.updatedAt)}
        </div>
      )}

      {/* header */}
      <header className="flex items-center gap-3 px-4 py-3">
        <Avatar name={post.author.name} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[1.125rem] font-semibold text-ink">{post.author.name}</div>
          <div className="truncate text-[1.125rem] text-ink-muted">
            {personLine(post.author)}
            {!isDraft && post.publishedAt && <> · {timeAgo(post.publishedAt)}</>}
          </div>
        </div>
        {post.type === "reel" && <Chip className="hidden sm:inline-flex"><ReelIcon size={12} /> Reel</Chip>}
        {post.type === "video" && <Chip className="hidden sm:inline-flex"><VideoIcon size={12} /> Video</Chip>}
        {!post.isOfficial && post.visibility !== "all" && (
          <Chip className="hidden max-w-[160px] truncate sm:inline-flex">{audienceLabel(post, a.deptName)}</Chip>
        )}
        <MoreMenu items={menu} />
      </header>

      {/* official notice block */}
      {post.isOfficial && (
        <div className="flex flex-wrap gap-1.5 px-4 pb-2">
          <Chip tone="brand"><ShieldIcon size={12} /> Official notice</Chip>
          <Chip><PeopleIcon size={12} /> {audienceLabel(post, a.deptName)}</Chip>
          {post.expiresAt && <Chip><ClockIcon size={12} /> Expires {shortDate(post.expiresAt)}</Chip>}
        </div>
      )}

      {/* text-first posts: title + text above (no media) */}
      {!hasMedia && (
        <div className="px-4 pb-3">
          {post.title && (
            <button type="button" onClick={() => a.onOpen(post)} className="block text-left font-heading text-[1.125rem] font-semibold text-ink hover:text-brand">
              {post.title}
            </button>
          )}
          {post.content && (
            <p className="mt-1 text-[1.125rem] leading-relaxed text-ink-secondary">
              <RichText text={post.content} clamp={320} />
            </p>
          )}
        </div>
      )}

      {hasMedia && (
        <div className="border-y border-line">
          <MediaView type={post.type} media={post.attachments} onOpen={() => a.onOpen(post)} />
        </div>
      )}

      {/* actions */}
      {!isDraft && (
        <div className="flex items-center gap-4 px-4 pt-3 text-[1.125rem] text-ink-secondary">
          <button
            type="button"
            onClick={toggleLike}
            aria-label={post.likedByMe ? "Unlike" : "Like"}
            className={cx("flex min-h-[48px] items-center gap-2 font-bold hover:text-ink", post.likedByMe && "text-brand-600 hover:text-brand-600")}
          >
            <HeartIcon size={24} filled={post.likedByMe} /> {compact(post.likeCount)}
          </button>
          <button type="button" onClick={() => a.onOpen(post)} aria-label="Comments" className="flex min-h-[48px] items-center gap-2 font-bold hover:text-ink">
            <CommentIcon size={24} /> {compact(post.commentCount)}
          </button>
          <button
            type="button"
            disabled={!showSeen}
            onClick={() => a.onShowViewers(post)}
            className={cx("ml-auto flex min-h-[48px] items-center gap-1.5 text-[1.125rem] text-ink-muted", showSeen && "hover:text-ink")}
          >
            <EyeIcon size={15} />
            {isVideo ? `${compact(post.viewCount)} views` : `Seen by ${compact(post.viewCount)}`}
          </button>
        </div>
      )}

      {/* caption under media */}
      {hasMedia && (post.title || post.content) && (
        <div className="px-4 pt-2 text-[1.125rem] text-ink">
          {post.title && <div className="font-semibold">{post.title}</div>}
          {post.content && (
            <p>
              <span className="mr-1 font-semibold">{post.author.name}</span>
              <RichText text={post.content} clamp={140} className="text-ink-secondary" />
            </p>
          )}
        </div>
      )}

      {isDraft ? (
        <div className="flex gap-2 px-4 py-3">
          <button type="button" onClick={() => a.onEdit(post)} className="min-h-[48px] rounded-[12px] border-2 border-line px-4 text-[1.125rem] font-bold text-ink hover:bg-sidebar">
            Edit & post
          </button>
          <button type="button" onClick={() => a.onDelete(post)} className="min-h-[48px] rounded-[12px] border-2 border-[#FCA5A5] px-4 text-[1.125rem] font-bold text-[#991B1B] hover:bg-[#FEE2E2]">
            Delete
          </button>
        </div>
      ) : (
        <>
          {post.commentCount > 0 && (
            <button type="button" onClick={() => a.onOpen(post)} className="min-h-[48px] px-4 text-left text-[1.125rem] font-bold text-ink-muted hover:text-ink">
              View all {post.commentCount} comment{post.commentCount === 1 ? "" : "s"}
            </button>
          )}
          <form
            onSubmit={(e) => { e.preventDefault(); sendComment(); }}
            className="mt-2 flex items-center gap-3 border-t border-divider px-4 py-2.5"
          >
            <Avatar name={a.me?.name ?? "?"} size={36} />
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              placeholder="Add a comment…"
              className="min-h-[48px] min-w-0 flex-1 bg-transparent text-[1.125rem] text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={!comment.trim() || sending}
              className="min-h-[48px] px-2 text-[1.125rem] font-bold text-brand-600 disabled:text-ink-muted"
            >
              Post
            </button>
          </form>
        </>
      )}
    </article>
  );
}
