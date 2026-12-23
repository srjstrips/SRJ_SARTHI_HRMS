import { apiJson, authFetch } from "@/lib/api";

export type PostType = "text" | "photo" | "video" | "reel";
export type Visibility = "all" | "my_department" | "custom";
export type FeedTab = "all" | "official" | "my_department" | "reels" | "mine" | "drafts";

export interface Person {
  id: number;
  name: string;
  role: string;
  designation: string | null;
  profilePicture: string | null;
  department: { id: number; name: string } | null;
}

export interface Media {
  id: number;
  fileName: string;
  fileSize: number;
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

export interface PostDetail extends Post {
  comments: Comment[];
}

export interface FeedPage {
  pinned: Post[];
  items: Post[];
  nextCursor: number | null;
}

export interface Me {
  id: number;
  name: string;
  role: string;
  designation: string | null;
  departmentId: number | null;
  department: { id: number; name: string } | null;
}

export const PRIVILEGED = ["super_admin", "director", "hr", "hod"];
export const SEE_VIEWERS = ["super_admin", "director", "hr"];
export const MAX_PHOTOS = 10;
export const MAX_CAPTION = 2200;
export const MAX_PHOTO_MB = 15;
export const MAX_VIDEO_MB = 100;
export const MAX_REEL_SECONDS = 60;

export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin",
  director: "Director",
  hr: "HR",
  hod: "HOD",
  sub_hod: "Sub HOD",
  employee: "Employee",
};

export const feedApi = {
  feed: (tab: FeedTab, cursor?: number | null, limit = 10) =>
    apiJson<FeedPage>(`/notices?tab=${tab}&limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  get: (id: number) => apiJson<PostDetail>(`/notices/${id}`),
  remove: (id: number) => apiJson<{ ok: true }>(`/notices/${id}`, { method: "DELETE" }),
  like: (id: number) => apiJson<{ liked: boolean; likeCount: number }>(`/notices/${id}/like`, { method: "POST" }),
  comment: (id: number, content: string, parentId?: number) =>
    apiJson<Comment>(`/notices/${id}/comments`, { method: "POST", body: JSON.stringify({ content, parentId }) }),
  likeComment: (commentId: number) =>
    apiJson<{ liked: boolean; likeCount: number }>(`/notices/comments/${commentId}/like`, { method: "POST" }),
  deleteComment: (commentId: number) => apiJson<{ ok: true }>(`/notices/comments/${commentId}`, { method: "DELETE" }),
  viewers: (id: number) => apiJson<(Person & { seenAt: string })[]>(`/notices/${id}/views`),
  markViewed: (ids: number[]) =>
    apiJson<{ ok: true }>("/notices/views", { method: "POST", body: JSON.stringify({ ids }) }),
};

/**
 * Multipart create/update with upload progress (videos can be large, fetch has no progress).
 * Retries once after a token refresh if the access token had expired.
 */
export async function sendPost(
  method: "POST" | "PATCH",
  path: string,
  form: FormData,
  onProgress?: (pct: number) => void,
): Promise<PostDetail> {
  const attempt = () =>
    new Promise<{ status: number; body: any }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, `/api${path}`);
      const token = localStorage.getItem("accessToken");
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let body: any = null;
        try { body = JSON.parse(xhr.responseText); } catch { /* not json */ }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new Error("Failed to fetch"));
      xhr.send(form);
    });

  let res = await attempt();
  if (res.status === 401) {
    // authFetch refreshes the token (or sends the user to login)
    await authFetch("/users/me");
    res = await attempt();
  }
  if (res.status === 413) throw new Error(`File is too large (max ${MAX_VIDEO_MB} MB)`);
  if (res.status < 200 || res.status >= 300) {
    const m = res.body?.message;
    throw new Error(Array.isArray(m) ? m.join(", ") : m ?? "Could not save the post");
  }
  return res.body as PostDetail;
}

/* ───────────── "Seen by" batching ───────────── */

const seenQueue = new Set<number>();
const seenSent = new Set<number>();
let seenTimer: ReturnType<typeof setTimeout> | null = null;

export function queueSeen(id: number) {
  if (seenSent.has(id)) return;
  seenQueue.add(id);
  if (!seenTimer) {
    seenTimer = setTimeout(() => {
      const ids = [...seenQueue];
      seenQueue.clear();
      seenTimer = null;
      ids.forEach((i) => seenSent.add(i));
      if (ids.length) feedApi.markViewed(ids).catch(() => ids.forEach((i) => seenSent.delete(i)));
    }, 2500);
  }
}

/* ───────────── formatting ───────────── */

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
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

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function longDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

export function compact(n: number) {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k`;
  return String(n);
}

export function personLine(p: Person) {
  return [p.designation || ROLE_LABEL[p.role] || p.role, p.department?.name].filter(Boolean).join(" · ");
}

export function audienceLabel(post: Post, deptName?: (id: number) => string | undefined) {
  if (post.visibility === "all") return "All employees";
  if (post.visibility === "my_department") {
    const n = post.targetDeptIds[0] !== undefined ? deptName?.(post.targetDeptIds[0]) : undefined;
    return n ? `Dept: ${n}` : post.author.department ? `Dept: ${post.author.department.name}` : "My department";
  }
  const parts = [
    ...post.targetDeptIds.map((d) => deptName?.(d) ?? `Dept #${d}`),
    ...post.targetRoles.map((r) => ROLE_LABEL[r] ?? r),
  ];
  if (parts.length <= 2) return parts.join(", ");
  return `${parts.slice(0, 2).join(", ")} +${parts.length - 2}`;
}
