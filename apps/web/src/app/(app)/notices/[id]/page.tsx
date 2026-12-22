"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Notice {
  id: number; title: string; content: string; createdAt: string;
  user: { id: number; name: string };
  attachments: { id: number; fileName: string; fileUrl: string }[];
  likes: { userId: number }[];
  comments: { id: number; content: string; createdAt: string; user: { name: string } }[];
}

export default function NoticeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [postBusy, setPostBusy] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [meId, setMeId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<Notice>(`/notices/${id}`);
      setNotice(data);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    apiJson<{ id: number }>("/users/me").then((u) => setMeId(u.id)).catch(() => {});
  }, [id]);

  async function toggleLike() {
    if (!notice) return;
    setLikeBusy(true);
    try {
      await apiJson(`/notices/${id}/like`, { method: "POST" });
      setNotice(await apiJson<Notice>(`/notices/${id}`));
    } catch (e) { toast.error((e as Error).message); } finally { setLikeBusy(false); }
  }

  async function postComment() {
    if (!comment.trim()) return;
    setPostBusy(true);
    try {
      await apiJson(`/notices/${id}/comments`, { method: "POST", body: JSON.stringify({ content: comment }) });
      setComment("");
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setPostBusy(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!notice) return <div className="py-20 text-center text-ink-muted">Notice not found</div>;
  const likedByMe = meId != null && notice.likes.some((l) => l.userId === meId);

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <a href="/notices" className="text-sm text-ink-muted hover:text-ink">← Notices</a>

      <div className="rounded-card border border-line bg-card p-6">
        <h1 className="text-xl font-semibold text-ink">{notice.title}</h1>
        <div className="mt-1 flex gap-3 text-xs text-ink-muted">
          <span>{notice.user?.name}</span>
          <span>{new Date(notice.createdAt).toLocaleDateString()}</span>
        </div>
        <div className="mt-4 text-sm text-ink-secondary whitespace-pre-wrap">{notice.content}</div>

        {notice.attachments?.length > 0 && (
          <div className="mt-4 space-y-1">
            <p className="text-xs font-medium text-ink-muted">Attachments</p>
            {notice.attachments.map((a) => (
              <a key={a.id} href={a.fileUrl} target="_blank" rel="noreferrer"
                className="flex items-center gap-2 text-sm text-brand-500 hover:underline">
                📎 {a.fileName}
              </a>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center gap-4">
          <button onClick={toggleLike} disabled={likeBusy}
            className={`flex items-center gap-1 text-sm font-medium ${likedByMe ? "text-brand-500" : "text-ink-muted hover:text-ink"}`}>
            {likedByMe ? "❤️" : "🤍"} {notice.likes.length}
          </button>
          <span className="text-sm text-ink-muted">💬 {notice.comments.length}</span>
        </div>
      </div>

      <div className="rounded-card border border-line bg-card p-4 space-y-3">
        <h2 className="font-medium text-ink">Comments</h2>
        {notice.comments?.map((c) => (
          <div key={c.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
            <div className="flex justify-between text-xs text-ink-muted mb-1">
              <span className="font-medium text-ink-secondary">{c.user?.name}</span>
              <span>{new Date(c.createdAt).toLocaleDateString()}</span>
            </div>
            <p className="text-sm text-ink">{c.content}</p>
          </div>
        ))}
        {!notice.comments?.length && <p className="text-sm text-ink-muted">No comments yet</p>}

        <div className="flex gap-2 pt-2">
          <input value={comment} onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && postComment()}
            placeholder="Write a comment…"
            className="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <button onClick={postComment} disabled={postBusy || !comment.trim()}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">
            Post
          </button>
        </div>
      </div>
    </div>
  );
}
