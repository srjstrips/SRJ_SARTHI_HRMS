import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { mkdir, rename, rm, stat, unlink } from "fs/promises";
import { randomBytes } from "crypto";
import * as path from "path";
import type { Prisma, PostStatus, PostType, PostVisibility, Role } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PushService } from "../notifications/push.service";

export const uploadRoot = () =>
  path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));
export const postsTmpDir = () => path.join(uploadRoot(), "posts", "tmp");

export const MAX_PHOTOS = 10;
export const MAX_CAPTION = 2200;
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const PHOTO_MIME = /^image\/(jpeg|png|webp)$/;
const VIDEO_MIME = /^video\/(mp4|quicktime|webm)$/;
const POST_TYPES: PostType[] = ["text", "photo", "video", "reel"];
const VISIBILITIES: PostVisibility[] = ["all", "my_department", "custom"];
const ROLES: Role[] = ["super_admin", "director", "hr", "hod", "sub_hod", "employee"];

/** Roles that see every post (moderation). */
const SEE_ALL: string[] = ["super_admin", "director", "hr"];
/** Roles that may mark a post official, pin it or give it an expiry. */
const PRIVILEGED: string[] = ["super_admin", "director", "hr", "hod"];
/** Roles that may delete anyone's post or comment. */
const MODERATORS: string[] = ["super_admin", "hr"];

export type FeedTab = "all" | "official" | "my_department" | "reels" | "mine" | "drafts";

export interface UploadedMedia {
  path: string; // multer temp file on disk
  originalname: string;
  mimetype: string;
  size: number;
}

export interface PostInput {
  type?: string;
  title?: string | null;
  content?: string;
  visibility?: string;
  targetDeptIds?: number[];
  targetRoles?: string[];
  isOfficial?: boolean;
  isPinned?: boolean;
  expiresAt?: string | null;
  status?: string;
  removeAttachmentIds?: number[];
  attachmentOrder?: number[];
}

interface Viewer {
  id: number;
  role: string;
}

const authorSelect = {
  id: true,
  name: true,
  role: true,
  designation: true,
  profilePicture: true,
  department: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class NoticesService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private push: PushService,
  ) {}

  // ───────────────────────── feed ─────────────────────────

  async feed(viewer: Viewer, tab: FeedTab, cursor?: number, limit = 10) {
    const me = await this.viewerInfo(viewer.id);
    const take = Math.min(Math.max(limit, 1), 30);

    if (tab === "drafts") {
      const drafts = await this.prisma.notice.findMany({
        where: { userId: viewer.id, status: "draft" },
        include: this.postInclude(viewer.id),
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: take + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      return this.page(drafts, take, [], viewer);
    }

    const where: Prisma.NoticeWhereInput = {
      AND: [this.liveWhere(), this.visibleWhere(viewer, me), this.tabWhere(tab, viewer, me)],
    };

    // Pinned posts are shown above the feed on the first page only (not on "mine").
    const pinned =
      !cursor && tab !== "mine"
        ? await this.prisma.notice.findMany({
            where: { AND: [where, { isPinned: true }] },
            include: this.postInclude(viewer.id),
            orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
            take: 5,
          })
        : [];

    const items = await this.prisma.notice.findMany({
      where: tab === "mine" ? where : { AND: [where, { isPinned: false }] },
      include: this.postInclude(viewer.id),
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return this.page(items, take, pinned, viewer);
  }

  async getOne(viewer: Viewer, id: number) {
    const post = await this.prisma.notice.findUnique({
      where: { id },
      include: this.postInclude(viewer.id),
    });
    if (!post) throw new NotFoundException("Post not found");
    await this.assertCanSee(viewer, post);

    if (post.status === "published") {
      await this.prisma.noticeView
        .create({ data: { noticeId: id, userId: viewer.id } })
        .catch(() => undefined); // already seen
    }

    const comments = await this.prisma.noticeComment.findMany({
      where: { noticeId: id, parentId: null },
      include: {
        user: { select: authorSelect },
        likes: { where: { userId: viewer.id }, select: { userId: true } },
        _count: { select: { likes: true } },
        replies: {
          include: {
            user: { select: authorSelect },
            likes: { where: { userId: viewer.id }, select: { userId: true } },
            _count: { select: { likes: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const shapeComment = (c: any) => ({
      id: c.id,
      content: c.content,
      createdAt: c.createdAt,
      parentId: c.parentId,
      user: c.user,
      likeCount: c._count.likes,
      likedByMe: c.likes.length > 0,
    });

    return {
      ...this.shape(post, viewer),
      comments: comments.map((c) => ({
        ...shapeComment(c),
        replies: c.replies.map(shapeComment),
      })),
    };
  }

  /** People who have seen a post — only the author and moderators. */
  async viewers(viewer: Viewer, id: number) {
    const post = await this.mustFind(id);
    if (post.userId !== viewer.id && !SEE_ALL.includes(viewer.role)) throw new ForbiddenException();
    const rows = await this.prisma.noticeView.findMany({
      where: { noticeId: id },
      include: { user: { select: authorSelect } },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return rows.map((r) => ({ ...r.user, seenAt: r.createdAt }));
  }

  /** Mark posts as seen (called by the feed as posts scroll into view). */
  async markViewed(viewer: Viewer, ids: number[]) {
    const clean = [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 50);
    if (!clean.length) return { ok: true, count: 0 };
    const me = await this.viewerInfo(viewer.id);
    const visible = await this.prisma.notice.findMany({
      where: { AND: [{ id: { in: clean } }, this.liveWhere(), this.visibleWhere(viewer, me)] },
      select: { id: true },
    });
    const res = await this.prisma.noticeView.createMany({
      data: visible.map((p) => ({ noticeId: p.id, userId: viewer.id })),
      skipDuplicates: true,
    });
    return { ok: true, count: res.count };
  }

  // ───────────────────────── create / update / delete ─────────────────────────

  async create(viewer: Viewer, input: PostInput, files: UploadedMedia[]) {
    try {
      const me = await this.viewerInfo(viewer.id);
      const type = this.parseType(input.type ?? "text");
      const status = this.parseStatus(input.status ?? "published");
      const data = this.buildFields(viewer, me, input, true);
      this.validateFiles(type, files);

      const content = data.content ?? "";
      if (status === "published") {
        this.assertPublishable(type, data.title ?? null, content, files.length);
      }

      const post = await this.prisma.notice.create({
        data: {
          userId: viewer.id,
          type,
          status,
          title: data.title ?? null,
          content,
          visibility: data.visibility ?? "all",
          targetDeptIds: data.targetDeptIds ?? [],
          targetRoles: data.targetRoles ?? [],
          isOfficial: data.isOfficial ?? false,
          isPinned: data.isPinned ?? false,
          expiresAt: data.expiresAt ?? null,
          publishedAt: status === "published" ? new Date() : null,
        },
      });

      await this.storeFiles(viewer.id, post.id, files, 0);
      if (status === "published") this.notifyOfficial(post.id).catch(() => undefined);
      return this.getOne(viewer, post.id);
    } finally {
      await this.cleanupTmp(files);
    }
  }

  async update(viewer: Viewer, id: number, input: PostInput, files: UploadedMedia[]) {
    try {
      const post = await this.prisma.notice.findUnique({
        where: { id },
        include: { attachments: true },
      });
      if (!post) throw new NotFoundException("Post not found");
      if (post.userId !== viewer.id) throw new ForbiddenException("Only the author can edit this post");

      const me = await this.viewerInfo(viewer.id);
      const type = input.type !== undefined ? this.parseType(input.type) : post.type;
      const status = input.status !== undefined ? this.parseStatus(input.status) : post.status;
      if (post.status === "published" && status === "draft") {
        throw new BadRequestException("A published post cannot go back to draft");
      }
      const data = this.buildFields(viewer, me, input, false);
      this.validateFiles(type, files);

      const removeIds = new Set((input.removeAttachmentIds ?? []).map(Number));
      const kept = post.attachments.filter((a) => !removeIds.has(a.id));
      const totalMedia = kept.length + files.length;
      this.assertMediaFitsType(type, kept.map((a) => a.mimeType), files);
      const title = data.title !== undefined ? data.title : post.title;
      const content = data.content !== undefined ? data.content : post.content;
      if (status === "published") this.assertPublishable(type, title, content, totalMedia);

      const becomingPublished = post.status === "draft" && status === "published";
      await this.prisma.notice.update({
        where: { id },
        data: {
          ...data,
          type,
          status,
          ...(becomingPublished ? { publishedAt: new Date() } : {}),
        },
      });

      // Remove media
      const removed = post.attachments.filter((a) => removeIds.has(a.id));
      if (removed.length) {
        await this.prisma.noticeAttachment.deleteMany({ where: { id: { in: removed.map((a) => a.id) } } });
        await Promise.all(removed.map((a) => this.deleteFile(a.filePath)));
      }

      // Re-order kept media (ids not listed keep their relative order after the listed ones)
      const order = (input.attachmentOrder ?? []).map(Number).filter((aid) => kept.some((k) => k.id === aid));
      const sorted = [
        ...order.map((aid) => kept.find((k) => k.id === aid)!),
        ...kept.filter((k) => !order.includes(k.id)).sort((a, b) => a.sortOrder - b.sortOrder),
      ];
      await Promise.all(
        sorted.map((a, i) =>
          a.sortOrder === i ? null : this.prisma.noticeAttachment.update({ where: { id: a.id }, data: { sortOrder: i } }),
        ),
      );

      await this.storeFiles(viewer.id, id, files, sorted.length);
      if (becomingPublished) this.notifyOfficial(id).catch(() => undefined);
      return this.getOne(viewer, id);
    } finally {
      await this.cleanupTmp(files);
    }
  }

  async delete(viewer: Viewer, id: number) {
    const post = await this.prisma.notice.findUnique({ where: { id }, include: { attachments: true } });
    if (!post) throw new NotFoundException("Post not found");
    if (post.userId !== viewer.id && !MODERATORS.includes(viewer.role)) throw new ForbiddenException();
    await this.prisma.notice.delete({ where: { id } });
    await rm(path.join(uploadRoot(), "posts", `p${id}`), { recursive: true, force: true }).catch(() => undefined);
    await Promise.all(post.attachments.map((a) => this.deleteFile(a.filePath)));
    return { ok: true };
  }

  // ───────────────────────── likes / comments ─────────────────────────

  async toggleLike(viewer: Viewer, id: number) {
    await this.assertCanSee(viewer, await this.mustFind(id), true);
    const key = { noticeId_userId: { noticeId: id, userId: viewer.id } };
    const existing = await this.prisma.noticeLike.findUnique({ where: key });
    if (existing) await this.prisma.noticeLike.delete({ where: key });
    else await this.prisma.noticeLike.create({ data: { noticeId: id, userId: viewer.id } });
    const likeCount = await this.prisma.noticeLike.count({ where: { noticeId: id } });
    return { liked: !existing, likeCount };
  }

  async addComment(viewer: Viewer, id: number, content: string, parentId?: number) {
    const text = typeof content === "string" ? content.trim() : "";
    if (!text) throw new BadRequestException("Comment cannot be empty");
    if (text.length > 1000) throw new BadRequestException("Comment is too long (max 1000 characters)");
    await this.assertCanSee(viewer, await this.mustFind(id), true);

    let parent: number | null = null;
    if (parentId) {
      const p = await this.prisma.noticeComment.findUnique({ where: { id: parentId } });
      if (!p || p.noticeId !== id) throw new BadRequestException("Invalid reply");
      parent = p.parentId ?? p.id; // replies are one level deep
    }
    const c = await this.prisma.noticeComment.create({
      data: { noticeId: id, userId: viewer.id, content: text, parentId: parent },
      include: { user: { select: authorSelect } },
    });
    return { id: c.id, content: c.content, createdAt: c.createdAt, parentId: c.parentId, user: c.user, likeCount: 0, likedByMe: false, replies: [] };
  }

  async toggleCommentLike(viewer: Viewer, commentId: number) {
    const c = await this.prisma.noticeComment.findUnique({ where: { id: commentId } });
    if (!c) throw new NotFoundException("Comment not found");
    await this.assertCanSee(viewer, await this.mustFind(c.noticeId), true);
    const key = { commentId_userId: { commentId, userId: viewer.id } };
    const existing = await this.prisma.noticeCommentLike.findUnique({ where: key });
    if (existing) await this.prisma.noticeCommentLike.delete({ where: key });
    else await this.prisma.noticeCommentLike.create({ data: { commentId, userId: viewer.id } });
    const likeCount = await this.prisma.noticeCommentLike.count({ where: { commentId } });
    return { liked: !existing, likeCount };
  }

  async deleteComment(viewer: Viewer, commentId: number) {
    const c = await this.prisma.noticeComment.findUnique({ where: { id: commentId }, include: { notice: true } });
    if (!c) throw new NotFoundException("Comment not found");
    const isPostAuthor = c.notice.userId === viewer.id;
    if (c.userId !== viewer.id && !isPostAuthor && !MODERATORS.includes(viewer.role)) {
      throw new ForbiddenException();
    }
    await this.prisma.noticeComment.delete({ where: { id: commentId } });
    return { ok: true };
  }

  // ───────────────────────── media files ─────────────────────────

  /** Short-lived signed URL so <img>/<video> tags can load media without an auth header. */
  mediaUrl(attachmentId: number, viewerId: number) {
    const t = this.jwt.sign(
      { a: attachmentId, u: viewerId, p: "post-media" },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: "6h" },
    );
    return `/api/notices/media/${attachmentId}?t=${encodeURIComponent(t)}`;
  }

  async resolveMedia(attachmentId: number, token: string) {
    let payload: any;
    try {
      payload = this.jwt.verify(token, { secret: process.env.JWT_ACCESS_SECRET });
    } catch {
      throw new ForbiddenException("Link expired, reload the page");
    }
    if (payload?.p !== "post-media" || payload?.a !== attachmentId) throw new ForbiddenException();
    const a = await this.prisma.noticeAttachment.findUnique({ where: { id: attachmentId } });
    if (!a) throw new NotFoundException();
    const full = path.resolve(uploadRoot(), a.filePath);
    if (!full.startsWith(uploadRoot() + path.sep)) throw new NotFoundException();
    const s = await stat(full).catch(() => null);
    if (!s) throw new NotFoundException("File missing");
    return { full, size: s.size, mime: a.mimeType, name: a.fileName };
  }

  // ───────────────────────── helpers ─────────────────────────

  private postInclude(viewerId: number) {
    return {
      user: { select: authorSelect },
      attachments: { orderBy: { sortOrder: "asc" as const } },
      likes: { where: { userId: viewerId }, select: { userId: true } },
      views: { where: { userId: viewerId }, select: { userId: true } },
      _count: { select: { likes: true, comments: true, views: true } },
    } satisfies Prisma.NoticeInclude;
  }

  private shape(post: any, viewer: Viewer) {
    return {
      id: post.id,
      type: post.type,
      status: post.status,
      title: post.title,
      content: post.content,
      visibility: post.visibility,
      targetDeptIds: post.targetDeptIds,
      targetRoles: post.targetRoles,
      isOfficial: post.isOfficial,
      isPinned: post.isPinned,
      expiresAt: post.expiresAt,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      author: post.user,
      attachments: post.attachments.map((a: any) => ({
        id: a.id,
        fileName: a.fileName,
        fileSize: a.fileSize,
        mimeType: a.mimeType,
        sortOrder: a.sortOrder,
        kind: a.mimeType.startsWith("video/") ? "video" : a.mimeType.startsWith("image/") ? "image" : "file",
        url: this.mediaUrl(a.id, viewer.id),
      })),
      likeCount: post._count.likes,
      commentCount: post._count.comments,
      viewCount: post._count.views,
      likedByMe: post.likes.length > 0,
      seenByMe: post.views.length > 0,
      canEdit: post.userId === viewer.id,
      canDelete: post.userId === viewer.id || MODERATORS.includes(viewer.role),
      // Legacy fields: keep the old Notices screens working until they are replaced.
      user: post.user,
      likes: post.likes,
      _count: post._count,
    };
  }

  private page(rows: any[], take: number, pinned: any[], viewer: Viewer) {
    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    return {
      pinned: pinned.map((p) => this.shape(p, viewer)),
      items: items.map((p) => this.shape(p, viewer)),
      nextCursor: hasMore ? items[items.length - 1].id : null,
    };
  }

  private async viewerInfo(userId: number) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, subDepartmentId: true },
    });
    return { deptId: u?.departmentId ?? null, subDeptId: u?.subDepartmentId ?? null };
  }

  private liveWhere(): Prisma.NoticeWhereInput {
    return {
      status: "published",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
  }

  private visibleWhere(viewer: Viewer, me: { deptId: number | null; subDeptId: number | null }): Prisma.NoticeWhereInput {
    if (SEE_ALL.includes(viewer.role)) return {};
    const or: Prisma.NoticeWhereInput[] = [
      { userId: viewer.id },
      { visibility: "all", targetSubDeptId: null },
      { visibility: "custom", targetRoles: { has: viewer.role as Role } },
    ];
    if (me.deptId) {
      or.push({ visibility: { in: ["my_department", "custom"] }, targetDeptIds: { has: me.deptId } });
    }
    if (me.subDeptId) or.push({ targetSubDeptId: me.subDeptId });
    return { OR: or };
  }

  private tabWhere(tab: FeedTab, viewer: Viewer, me: { deptId: number | null }): Prisma.NoticeWhereInput {
    switch (tab) {
      case "official":
        return { isOfficial: true };
      case "reels":
        return { type: "reel" };
      case "mine":
        return { userId: viewer.id };
      case "my_department":
        return me.deptId ? { user: { departmentId: me.deptId } } : { id: -1 };
      default:
        return {};
    }
  }

  private async assertCanSee(viewer: Viewer, post: any, mustBeLive = false) {
    if (post.userId === viewer.id) return;
    if (post.status !== "published") throw new NotFoundException("Post not found");
    if (mustBeLive && post.expiresAt && post.expiresAt <= new Date()) {
      throw new BadRequestException("This post has expired");
    }
    if (SEE_ALL.includes(viewer.role)) return;
    const me = await this.viewerInfo(viewer.id);
    const ok = await this.prisma.notice.count({
      where: { AND: [{ id: post.id }, this.visibleWhere(viewer, me)] },
    });
    if (!ok) throw new NotFoundException("Post not found");
  }

  private async mustFind(id: number) {
    const post = await this.prisma.notice.findUnique({ where: { id } });
    if (!post) throw new NotFoundException("Post not found");
    return post;
  }

  private parseType(v: string): PostType {
    if (!POST_TYPES.includes(v as PostType)) throw new BadRequestException("Invalid post type");
    return v as PostType;
  }

  private parseStatus(v: string): PostStatus {
    if (v !== "draft" && v !== "published") throw new BadRequestException("Invalid status");
    return v;
  }

  /** Validates and normalises the editable fields. `creating` fills defaults. */
  private buildFields(
    viewer: Viewer,
    me: { deptId: number | null },
    input: PostInput,
    creating: boolean,
  ) {
    const out: {
      title?: string | null;
      content?: string;
      visibility?: PostVisibility;
      targetDeptIds?: number[];
      targetRoles?: Role[];
      isOfficial?: boolean;
      isPinned?: boolean;
      expiresAt?: Date | null;
    } = {};

    if (input.title !== undefined) {
      const t = (input.title ?? "").trim();
      if (t.length > 200) throw new BadRequestException("Title is too long (max 200 characters)");
      out.title = t || null;
    }
    if (input.content !== undefined) {
      const c = String(input.content ?? "").trim();
      if (c.length > MAX_CAPTION) throw new BadRequestException(`Caption is too long (max ${MAX_CAPTION} characters)`);
      out.content = c;
    }

    if (input.visibility !== undefined || creating) {
      const v = (input.visibility ?? "all") as PostVisibility;
      if (!VISIBILITIES.includes(v)) throw new BadRequestException("Invalid audience");
      out.visibility = v;
      if (v === "all") {
        out.targetDeptIds = [];
        out.targetRoles = [];
      } else if (v === "my_department") {
        if (!me.deptId) throw new BadRequestException("You are not in a department, choose another audience");
        out.targetDeptIds = [me.deptId];
        out.targetRoles = [];
      } else {
        const depts = [...new Set((input.targetDeptIds ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
        const roles = [...new Set((input.targetRoles ?? []).filter((r) => ROLES.includes(r as Role)))] as Role[];
        if (!depts.length && !roles.length) throw new BadRequestException("Pick at least one department or role");
        out.targetDeptIds = depts;
        out.targetRoles = roles;
      }
    }

    const privileged = PRIVILEGED.includes(viewer.role);
    const wantsFlag =
      input.isOfficial === true || input.isPinned === true || (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== "");
    if (wantsFlag && !privileged) {
      throw new ForbiddenException("Only HR and HODs can mark a post official, pin it or set an expiry");
    }
    if (input.isOfficial !== undefined) out.isOfficial = !!input.isOfficial;
    if (input.isPinned !== undefined) out.isPinned = !!input.isPinned;
    if (input.expiresAt !== undefined) {
      if (input.expiresAt === null || input.expiresAt === "") {
        out.expiresAt = null;
      } else {
        const d = new Date(input.expiresAt);
        if (Number.isNaN(d.getTime())) throw new BadRequestException("Invalid expiry date");
        // a date-only value means "until the end of that day"
        if (/^\d{4}-\d{2}-\d{2}$/.test(input.expiresAt)) d.setHours(23, 59, 59, 999);
        if (d <= new Date()) throw new BadRequestException("Expiry date must be in the future");
        out.expiresAt = d;
      }
    }
    return out;
  }

  private validateFiles(type: PostType, files: UploadedMedia[]) {
    if (!files.length) return;
    if (type === "text") throw new BadRequestException("Text posts cannot have photos or videos");
    this.assertMediaFitsType(type, [], files);
  }

  private assertMediaFitsType(type: PostType, keptMimes: string[], files: UploadedMedia[]) {
    const all = [...keptMimes, ...files.map((f) => f.mimetype)];
    if (type === "text" && all.length) throw new BadRequestException("Text posts cannot have photos or videos");
    if (type === "photo") {
      if (all.length > MAX_PHOTOS) throw new BadRequestException(`Up to ${MAX_PHOTOS} photos per post`);
      for (const f of files) {
        if (!PHOTO_MIME.test(f.mimetype)) throw new BadRequestException(`${f.originalname}: only JPG, PNG or WebP photos`);
        if (f.size > MAX_PHOTO_BYTES) throw new BadRequestException(`${f.originalname}: photo is larger than 15 MB`);
      }
      if (keptMimes.some((m) => !m.startsWith("image/"))) throw new BadRequestException("Remove the video first");
    }
    if (type === "video" || type === "reel") {
      if (all.length > 1) throw new BadRequestException("Only one video per post");
      for (const f of files) {
        if (!VIDEO_MIME.test(f.mimetype)) throw new BadRequestException(`${f.originalname}: only MP4, MOV or WebM videos`);
        if (f.size > MAX_VIDEO_BYTES) throw new BadRequestException(`${f.originalname}: video is larger than 100 MB`);
      }
      if (keptMimes.some((m) => !m.startsWith("video/"))) throw new BadRequestException("Remove the photos first");
    }
  }

  private assertPublishable(type: PostType, title: string | null, content: string, mediaCount: number) {
    if (type === "text" && !content && !title) throw new BadRequestException("Write something before posting");
    if (type === "photo" && mediaCount < 1) throw new BadRequestException("Add at least one photo");
    if ((type === "video" || type === "reel") && mediaCount !== 1) throw new BadRequestException("Add a video");
  }

  private async storeFiles(userId: number, postId: number, files: UploadedMedia[], startOrder: number) {
    if (!files.length) return;
    const dir = path.join("posts", `p${postId}`);
    await mkdir(path.join(uploadRoot(), dir), { recursive: true });
    let order = startOrder;
    for (const f of files) {
      const ext = (path.extname(f.originalname) || this.extFor(f.mimetype)).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 6);
      const key = path.posix.join("posts", `p${postId}`, `u${userId}-${Date.now()}-${randomBytes(6).toString("hex")}${ext}`);
      await rename(f.path, path.join(uploadRoot(), key));
      await this.prisma.noticeAttachment.create({
        data: {
          noticeId: postId,
          filePath: key,
          fileName: f.originalname.slice(0, 255),
          fileSize: f.size,
          mimeType: f.mimetype,
          sortOrder: order++,
        },
      });
    }
  }

  private extFor(mime: string) {
    return (
      { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm" } as Record<string, string>
    )[mime] ?? "";
  }

  private async deleteFile(rel: string) {
    const full = path.resolve(uploadRoot(), rel);
    if (full.startsWith(uploadRoot() + path.sep)) await unlink(full).catch(() => undefined);
  }

  /** Remove multer temp files that were not moved into place (validation errors etc). */
  private async cleanupTmp(files: UploadedMedia[]) {
    await Promise.all(files.map((f) => unlink(f.path).catch(() => undefined)));
  }

  /** Official posts send a push notification to everyone who can see them. */
  private async notifyOfficial(postId: number) {
    const post = await this.prisma.notice.findUnique({
      where: { id: postId },
      include: { user: { select: { name: true } } },
    });
    if (!post || !post.isOfficial || post.status !== "published") return;

    const where: Prisma.UserWhereInput = { status: "active", id: { not: post.userId } };
    if (post.visibility !== "all") {
      where.OR = [
        { role: { in: ["super_admin", "director", "hr"] } },
        ...(post.targetDeptIds.length ? [{ departmentId: { in: post.targetDeptIds } }] : []),
        ...(post.targetRoles.length ? [{ role: { in: post.targetRoles } }] : []),
      ];
    }
    const users = await this.prisma.user.findMany({ where, select: { id: true } });
    if (!users.length) return;
    const body = (post.title || post.content || "New official notice").slice(0, 120);
    await this.push.sendToUsers(users.map((u) => u.id), {
      title: `Official notice from ${post.user.name}`,
      body,
      data: { type: "notice", noticeId: String(post.id) },
    });
  }
}
