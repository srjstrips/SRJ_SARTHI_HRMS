"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import {
  audienceLabel, compact, feedApi, longDate, personLine, shortDate, timeAgo,
  type Comment, type Me, type Post, type PostDetail,
} from "./lib";
import {
  Avatar, Chip, ClockIcon, CommentIcon, EyeIcon, HeartIcon, MoreMenu, PeopleIcon, RichText, ShieldIcon,
} from "./bits";
import { MediaView } from "./MediaView";
import { canSeeViewers, useLike } from "./PostCard";

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");
const MODERATORS = ["super_admin", "hr"];

export function PostDetailView({
  postId,
  me,
  deptName,
  layout,
  onChange,
  onEdit,
  onDelete,
  onShowViewers,
}: {
  postId: number;
  me: Me | null;
  deptName: (id: number) => string | undefined;
  layout: "modal" | "page";
  onChange?: (p: Post) => void;
  onEdit?: (p: Post) => void;
  onDelete?: (p: Post) => void;
  onShowViewers: (p: Post) => void;
}) {
  const [post, setPost] = useState<PostDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: number; name: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [openReplies, setOpenReplies] = useState<Set<number>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    setPost(null);
    setError(null);
    feedApi.get(postId).then((p) => live && setPost(p)).catch((e) => live && setError((e as Error).message));
    return () => { live = false; };
  }, [postId]);

  const update = (p: Post) => {
    setPost((cur) => (cur ? { ...cur, ...p, comments: cur.comments } : cur));
    onChange?.(p);
  };
  const toggleLike = useLike(post ?? ({} as Post), update);

  if (error) return <div className="p-10 text-center text-[1.125rem] text-ink-secondary">{error}</div>;
  if (!post) return <div className="p-10 text-center text-[1.125rem] text-ink-muted">Loading…</div>;

  const hasMedia = post.attachments.length > 0 && post.type !== "text";
  const isVideo = post.type === "video" || post.type === "reel";
  const canModerate = !!me && (MODERATORS.includes(me.role) || post.author.id === me.id);

  function patchComment(id: number, fn: (c: Comment) => Comment) {
    setPost((cur) => cur && {
      ...cur,
      comments: cur.comments.map((c) =>
        c.id === id ? fn(c) : { ...c, replies: c.replies.map((r) => (r.id === id ? fn(r) : r)) },
      ),
    });
  }

  async function likeComment(c: Comment) {
    patchComment(c.id, (x) => ({ ...x, likedByMe: !x.likedByMe, likeCount: x.likeCount + (x.likedByMe ? -1 : 1) }));
    try {
      const r = await feedApi.likeComment(c.id);
      patchComment(c.id, (x) => ({ ...x, likedByMe: r.liked, likeCount: r.likeCount }));
    } catch (e) {
      patchComment(c.id, () => c);
      toast.error((e as Error).message);
    }
  }

  async function deleteComment(c: Comment) {
    if (!confirm("Delete this comment?")) return;
    try {
      await feedApi.deleteComment(c.id);
      const removed = 1 + (c.parentId ? 0 : c.replies.length);
      setPost((cur) => cur && {
        ...cur,
        commentCount: cur.commentCount - removed,
        comments: c.parentId
          ? cur.comments.map((t) => ({ ...t, replies: t.replies.filter((r) => r.id !== c.id) }))
          : cur.comments.filter((t) => t.id !== c.id),
      });
      onChange?.({ ...post!, commentCount: post!.commentCount - removed });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function send() {
    const body = text.trim();
    if (!body || sending || !post) return;
    setSending(true);
    try {
      const c = await feedApi.comment(post.id, body, replyTo?.id);
      setPost((cur) => cur && {
        ...cur,
        commentCount: cur.commentCount + 1,
        comments: c.parentId
          ? cur.comments.map((t) => (t.id === c.parentId ? { ...t, replies: [...t.replies, c] } : t))
          : [...cur.comments, c],
      });
      if (c.parentId) setOpenReplies((s) => new Set(s).add(c.parentId!));
      onChange?.({ ...post, commentCount: post.commentCount + 1 });
      setText("");
      setReplyTo(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const menu = [
    ...(post.canEdit && onEdit ? [{ label: "Edit post", onClick: () => onEdit(post) }] : []),
    ...(post.canDelete && onDelete ? [{ label: "Delete post", danger: true, onClick: () => onDelete(post) }] : []),
  ];

  const header = (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3">
      <Avatar name={post.author.name} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[1.125rem] font-semibold text-ink">{post.author.name}</div>
        <div className="truncate text-[1.125rem] text-ink-muted">{personLine(post.author)}</div>
      </div>
      {post.visibility !== "all" && <Chip className="hidden max-w-[150px] truncate sm:inline-flex">{audienceLabel(post, deptName)}</Chip>}
      <MoreMenu items={menu} />
    </div>
  );

  const commentRow = (c: Comment, isReply = false) => (
    <div key={c.id} className={cx("flex gap-3", isReply && "mt-3")}>
      <Avatar name={c.user.name} size={isReply ? 28 : 32} />
      <div className="min-w-0 flex-1">
        <p className="text-[1.125rem] text-ink">
          <span className="mr-1 font-semibold">{c.user.name}</span>
          <RichText text={c.content} />
        </p>
        <div className="mt-1 flex items-center gap-3 text-[1.125rem] text-ink-muted">
          <span>{timeAgo(c.createdAt)}</span>
          {c.likeCount > 0 && <span>{c.likeCount} like{c.likeCount === 1 ? "" : "s"}</span>}
          <button
            type="button"
            className="font-semibold hover:text-ink"
            onClick={() => {
              setReplyTo({ id: c.parentId ?? c.id, name: c.user.name });
              setText(`@${c.user.name.split(" ")[0]} `);
              inputRef.current?.focus();
            }}
          >
            Reply
          </button>
          {me && (c.user.id === me.id || canModerate) && (
            <button type="button" className="hover:text-danger" onClick={() => deleteComment(c)}>Delete</button>
          )}
        </div>
      </div>
      <button
        type="button"
        aria-label={c.likedByMe ? "Unlike comment" : "Like comment"}
        onClick={() => likeComment(c)}
        className={cx("self-start pt-1", c.likedByMe ? "text-brand" : "text-ink-muted hover:text-ink")}
      >
        <HeartIcon size={14} filled={c.likedByMe} />
      </button>
    </div>
  );

  const comments = (
    <div className="space-y-4">
      {/* caption as the first "comment" */}
      {(post.title || post.content || post.isOfficial) && (
        <div className="flex gap-3 border-b border-divider pb-4">
          <Avatar name={post.author.name} size={32} />
          <div className="min-w-0 flex-1">
            {post.isOfficial && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                <Chip tone="brand"><ShieldIcon size={12} /> Official notice</Chip>
                <Chip><PeopleIcon size={12} /> {audienceLabel(post, deptName)}</Chip>
                {post.expiresAt && <Chip><ClockIcon size={12} /> Expires {shortDate(post.expiresAt)}</Chip>}
              </div>
            )}
            {post.title && <div className="font-heading text-[1.125rem] font-semibold text-ink">{post.title}</div>}
            {post.content && (
              <p className="text-[1.125rem] text-ink">
                {hasMedia && <span className="mr-1 font-semibold">{post.author.name}</span>}
                <RichText text={post.content} />
              </p>
            )}
            <div className="mt-1 text-[1.125rem] text-ink-muted">{timeAgo(post.publishedAt ?? post.createdAt)}</div>
          </div>
        </div>
      )}
      {post.comments.length === 0 && (
        <p className="py-6 text-center text-[1.125rem] text-ink-muted">No comments yet. Start the conversation.</p>
      )}
      {post.comments.map((c) => (
        <div key={c.id}>
          {commentRow(c)}
          {c.replies.length > 0 && (
            <div className="ml-11">
              {openReplies.has(c.id) ? (
                c.replies.map((r) => commentRow(r, true))
              ) : (
                <button
                  type="button"
                  onClick={() => setOpenReplies((s) => new Set(s).add(c.id))}
                  className="mt-2 flex items-center gap-2 text-[1.125rem] font-semibold text-ink-muted hover:text-ink"
                >
                  <span className="h-px w-6 bg-ink-muted" /> View {c.replies.length} repl{c.replies.length === 1 ? "y" : "ies"}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  const showSeen = canSeeViewers(post, me);
  const footer = (
    <div className="border-t border-line">
      <div className="flex items-center gap-4 px-4 pt-3 text-ink-secondary">
        <button
          type="button"
          onClick={toggleLike}
          aria-label={post.likedByMe ? "Unlike" : "Like"}
          className={cx("hover:text-ink", post.likedByMe && "text-brand hover:text-brand")}
        >
          <HeartIcon size={22} filled={post.likedByMe} />
        </button>
        <button type="button" aria-label="Comment" onClick={() => inputRef.current?.focus()} className="hover:text-ink">
          <CommentIcon size={22} />
        </button>
        <button
          type="button"
          disabled={!showSeen}
          onClick={() => onShowViewers(post)}
          className={cx("ml-auto flex items-center gap-1.5 text-[1.125rem] text-ink-muted", showSeen && "hover:text-ink")}
        >
          <EyeIcon size={15} />
          {isVideo ? `${compact(post.viewCount)} views` : `Seen by ${compact(post.viewCount)}`}
        </button>
      </div>
      <div className="px-4 pb-3 pt-1.5">
        <div className="text-[1.125rem] font-semibold text-ink">{post.likeCount} like{post.likeCount === 1 ? "" : "s"}</div>
        {post.publishedAt && <div className="text-[1.125rem] text-ink-muted">{longDate(post.publishedAt)}</div>}
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); send(); }}
        className="border-t border-line px-4 py-2.5"
      >
        {replyTo && (
          <div className="mb-1.5 flex items-center justify-between text-[1.125rem] text-ink-muted">
            <span>Replying to <span className="font-semibold text-ink">{replyTo.name}</span></span>
            <button type="button" onClick={() => { setReplyTo(null); setText(""); }} className="hover:text-ink">Cancel</button>
          </div>
        )}
        <div className="flex items-center gap-3">
          <Avatar name={me?.name ?? "?"} size={30} />
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder="Add a comment…"
            className="min-w-0 flex-1 bg-transparent text-[1.125rem] text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <button type="submit" disabled={!text.trim() || sending} className="text-[1.125rem] font-semibold text-brand disabled:text-ink-muted">
            Post
          </button>
        </div>
      </form>
    </div>
  );

  // Text post, or a phone-sized screen: one column.
  if (!hasMedia) {
    return (
      <div className={cx("flex flex-col bg-card", layout === "modal" ? "max-h-[85vh]" : "rounded-card border border-line")}>
        {header}
        <div className="flex-1 overflow-y-auto px-4 py-4">{comments}</div>
        {footer}
      </div>
    );
  }

  return (
    <div
      className={cx(
        "flex flex-col overflow-hidden bg-card md:flex-row",
        layout === "modal" ? "max-h-[90vh] md:h-[min(86vh,760px)]" : "rounded-card border border-line md:h-[min(80vh,720px)]",
      )}
    >
      <div className="md:hidden">{header}</div>
      <div className="bg-[#0f1115] md:h-full md:flex-[1.25] md:border-r md:border-line">
        <MediaView type={post.type} media={post.attachments} fill />
      </div>
      <div className="flex min-h-0 flex-col md:w-[380px] md:shrink-0 lg:w-[420px]">
        <div className="hidden md:block">{header}</div>
        <div className="min-h-[160px] flex-1 overflow-y-auto px-4 py-4">{comments}</div>
        {footer}
      </div>
    </div>
  );
}
