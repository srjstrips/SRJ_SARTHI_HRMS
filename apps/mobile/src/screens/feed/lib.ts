import { api, apiBaseUrl } from "../../api/client";
import { storage } from "../../auth/storage";

export type PostType = "text" | "photo" | "video" | "reel";
export type Visibility = "all" | "my_department" | "custom";
export type FeedTab = "all" | "official" | "my_department" | "reels" | "mine" | "drafts";

export interface Person {
  id: number;
  name: string;
  role: string;
  designation: string | null;
  department: { id: number; name: string } | null;
}
export interface Media {
  id: number;
  fileName: string;
  mimeType: string;
  sortOrder: number;
  kind: "image" | "video" | "file";
  url: string;
}
export interface Post {
  id: number;
  type: PostType;
  status: "draft" | "published";
  title: string | null;
  content: string;
  visibility: Visibility;
  targetDeptIds: number[];
  targetRoles: string[];
  isOfficial: boolean;
  isPinned: boolean;
  expiresAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: Person;
  attachments: Media[];
  likeCount: number;
  commentCount: number;
  viewCount: number;
  likedByMe: boolean;
  seenByMe: boolean;
  canEdit: boolean;
  canDelete: boolean;
}
export interface Comment {
  id: number;
  content: string;
  createdAt: string;
  parentId: number | null;
  user: Person;
  likeCount: number;
  likedByMe: boolean;
  replies: Comment[];
}
export interface PostDetail extends Post { comments: Comment[] }
export interface FeedPage { pinned: Post[]; items: Post[]; nextCursor: number | null }

export const PRIVILEGED = ["super_admin", "director", "hr", "hod"];
export const MAX_PHOTOS = 10;
export const MAX_CAPTION = 2200;
export const MAX_VIDEO_MB = 100;
export const MAX_REEL_SECONDS = 60;

export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin", director: "Director", hr: "HR", hod: "HOD", sub_hod: "Sub HOD", employee: "Employee",
};

/** Media links come back as "/api/notices/media/..": make them absolute for Image/Video. */
export const mediaUri = (url: string) => (/^https?:/.test(url) ? url : `${apiBaseUrl()}${url}`);

export const feedApi = {
  feed: (tab: FeedTab, cursor?: number | null, limit = 10) =>
    api<FeedPage>(`/notices?tab=${tab}&limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  get: (id: number) => api<PostDetail>(`/notices/${id}`),
  remove: (id: number) => api<{ ok: true }>(`/notices/${id}`, { method: "DELETE" }),
  like: (id: number) => api<{ liked: boolean; likeCount: number }>(`/notices/${id}/like`, { method: "POST" }),
  comment: (id: number, content: string, parentId?: number) =>
    api<Comment>(`/notices/${id}/comments`, { method: "POST", body: JSON.stringify({ content, parentId }) }),
  likeComment: (id: number) => api<{ liked: boolean; likeCount: number }>(`/notices/comments/${id}/like`, { method: "POST" }),
  deleteComment: (id: number) => api<{ ok: true }>(`/notices/comments/${id}`, { method: "DELETE" }),
  markViewed: (ids: number[]) => api<{ ok: true }>("/notices/views", { method: "POST", body: JSON.stringify({ ids }) }),
};

/** Multipart create/update with upload progress (XHR, since fetch has none). Retries once after a token refresh. */
export async function sendPost(
  method: "POST" | "PATCH",
  path: string,
  form: FormData,
  onProgress?: (pct: number) => void,
): Promise<PostDetail> {
  const attempt = (token: string | null) =>
    new Promise<{ status: number; body: any }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, `${apiBaseUrl()}/api${path}`);
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let body: any = null;
        try { body = JSON.parse(xhr.responseText); } catch { /* not json */ }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new Error("Server se connection nahi ho paaya. Internet check karein."));
      xhr.send(form);
    });

  let res = await attempt(await storage.get("accessToken"));
  if (res.status === 401) {
    await api("/users/me").catch(() => undefined); // refreshes the token
    res = await attempt(await storage.get("accessToken"));
  }
  if (res.status === 413) throw new Error(`File is too large (max ${MAX_VIDEO_MB} MB)`);
  if (res.status < 200 || res.status >= 300) {
    const m = res.body?.message;
    throw new Error(Array.isArray(m) ? m.join(", ") : m ?? "Could not save the post");
  }
  return res.body as PostDetail;
}

/* ── "Seen by" batching ── */
const queue = new Set<number>();
const sent = new Set<number>();
let timer: ReturnType<typeof setTimeout> | null = null;
export function queueSeen(id: number) {
  if (sent.has(id)) return;
  queue.add(id);
  if (timer) return;
  timer = setTimeout(() => {
    const ids = [...queue];
    queue.clear();
    timer = null;
    ids.forEach((i) => sent.add(i));
    if (ids.length) feedApi.markViewed(ids).catch(() => ids.forEach((i) => sent.delete(i)));
  }, 2500);
}

/* ── formatting ── */
export function initials(name: string) {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase() || "?";
}
export function timeAgo(iso: string | null) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
export function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n);
}
export function personLine(p: Person) {
  return [p.designation || ROLE_LABEL[p.role] || p.role, p.department?.name].filter(Boolean).join(" · ");
}
export function audienceLabel(post: Post) {
  if (post.visibility === "all") return "All employees";
  if (post.visibility === "my_department") return post.author.department ? `Dept: ${post.author.department.name}` : "My department";
  const n = post.targetDeptIds.length + post.targetRoles.length;
  return `${n} group${n === 1 ? "" : "s"}`;
}
