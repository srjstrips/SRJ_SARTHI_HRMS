import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { mkdirSync, createReadStream } from "fs";
import { randomBytes } from "crypto";
import type { Response } from "express";
import {
  MAX_PHOTOS,
  MAX_VIDEO_BYTES,
  NoticesService,
  postsTmpDir,
  type FeedTab,
  type PostInput,
  type UploadedMedia,
} from "./notices.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Public } from "../auth/public.decorator";

const TABS: FeedTab[] = ["all", "official", "my_department", "reels", "mine", "drafts"];

/** Multipart uploads stream straight to disk (videos can be 100 MB). */
const uploadInterceptor = FilesInterceptor("files", MAX_PHOTOS, {
  storage: diskStorage({
    destination: (_req, _file, cb) => {
      const dir = postsTmpDir();
      try {
        mkdirSync(dir, { recursive: true });
        cb(null, dir);
      } catch (e) {
        cb(e as Error, dir);
      }
    },
    filename: (_req, _file, cb) => cb(null, `${Date.now()}-${randomBytes(8).toString("hex")}`),
  }),
  limits: { fileSize: MAX_VIDEO_BYTES, files: MAX_PHOTOS },
});

/** Multipart sends everything as strings; JSON bodies send real types. Accept both. */
function parseInput(body: any): PostInput {
  const b = body ?? {};
  const bool = (v: any) => (v === undefined ? undefined : v === true || v === "true" || v === "1" || v === 1);
  const arr = (v: any): any[] | undefined => {
    if (v === undefined || v === null || v === "") return undefined;
    if (Array.isArray(v)) return v;
    if (typeof v === "string") {
      try {
        const p = JSON.parse(v);
        return Array.isArray(p) ? p : [p];
      } catch {
        return v.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }
    return [v];
  };
  const str = (v: any) => (v === undefined ? undefined : v === null ? null : String(v));
  // Old clients send a single targetRole / targetDeptId instead of visibility.
  if (b.visibility === undefined && (b.targetRole || b.targetDeptId)) {
    b.visibility = "custom";
    if (b.targetRole) b.targetRoles = [b.targetRole];
    if (b.targetDeptId) b.targetDeptIds = [Number(b.targetDeptId)];
  }
  return {
    type: str(b.type) ?? undefined,
    title: str(b.title),
    content: str(b.content) ?? undefined,
    visibility: str(b.visibility) ?? undefined,
    targetDeptIds: arr(b.targetDeptIds)?.map(Number),
    targetRoles: arr(b.targetRoles)?.map(String),
    isOfficial: bool(b.isOfficial),
    isPinned: bool(b.isPinned),
    expiresAt: b.expiresAt === undefined ? undefined : b.expiresAt === null || b.expiresAt === "" ? null : String(b.expiresAt),
    status: str(b.status) ?? undefined,
    removeAttachmentIds: arr(b.removeAttachmentIds)?.map(Number),
    attachmentOrder: arr(b.attachmentOrder)?.map(Number),
  };
}

const viewerOf = (req: AuthedRequest) => ({ id: req.user.sub, role: req.user.role as string });

@Controller("notices")
@UseGuards(JwtAuthGuard)
export class NoticesController {
  constructor(private notices: NoticesService) {}

  /** Feed. ?tab=all|official|my_department|reels|mine|drafts&cursor=<id>&limit=10 */
  @Get()
  feed(
    @Req() req: AuthedRequest,
    @Query("tab") tab?: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit?: string,
  ) {
    // Old clients call GET /notices with no tab and expect a plain array.
    if (tab === undefined && cursor === undefined) {
      return this.notices
        .feed(viewerOf(req), "all", undefined, 30)
        .then((r) => [...r.pinned, ...r.items]);
    }
    const t = (TABS.includes(tab as FeedTab) ? tab : "all") as FeedTab;
    return this.notices.feed(viewerOf(req), t, cursor ? Number(cursor) : undefined, limit ? Number(limit) : 10);
  }

  /** Create a post. multipart/form-data: fields + files[] (photos, or one video). */
  @Post()
  @UseInterceptors(uploadInterceptor)
  create(@Req() req: AuthedRequest, @Body() body: any, @UploadedFiles() files: UploadedMedia[] = []) {
    return this.notices.create(viewerOf(req), parseInput(body), files ?? []);
  }

  /** Mark posts seen as they scroll into view. { ids: number[] } */
  @Post("views")
  markViewed(@Req() req: AuthedRequest, @Body("ids") ids: number[]) {
    return this.notices.markViewed(viewerOf(req), Array.isArray(ids) ? ids : []);
  }

  /** Signed media link used by <img>/<video>; supports Range for video seeking. */
  @Public()
  @Get("media/:attachmentId")
  async media(
    @Param("attachmentId", ParseIntPipe) attachmentId: number,
    @Query("t") token: string,
    @Req() req: AuthedRequest,
    @Res() res: Response,
  ) {
    const f = await this.notices.resolveMedia(attachmentId, token ?? "");
    res.set({
      "Content-Type": f.mime,
      "Accept-Ranges": "bytes",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    });

    const range = req.headers.range;
    const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : f.size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : f.size - 1;
      start = Math.max(0, start);
      end = Math.min(end, f.size - 1);
      if (start > end || start >= f.size) {
        res.status(416).set("Content-Range", `bytes */${f.size}`).end();
        return;
      }
      res.status(206).set({ "Content-Range": `bytes ${start}-${end}/${f.size}`, "Content-Length": String(end - start + 1) });
      createReadStream(f.full, { start, end }).pipe(res);
      return;
    }
    res.status(200).set("Content-Length", String(f.size));
    createReadStream(f.full).pipe(res);
  }

  @Get(":id")
  getOne(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.getOne(viewerOf(req), id);
  }

  /** Who has seen this post — author and HR/Director/Super admin only. */
  @Get(":id/views")
  viewers(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.viewers(viewerOf(req), id);
  }

  /** Edit / publish a draft. Same fields as create, plus removeAttachmentIds and attachmentOrder. */
  @Patch(":id")
  @UseInterceptors(uploadInterceptor)
  update(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: any,
    @UploadedFiles() files: UploadedMedia[] = [],
  ) {
    return this.notices.update(viewerOf(req), id, parseInput(body), files ?? []);
  }

  @Delete(":id")
  delete(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.delete(viewerOf(req), id);
  }

  @Post(":id/like")
  toggleLike(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.notices.toggleLike(viewerOf(req), id);
  }

  /** { content, parentId? } — parentId makes it a reply. */
  @Post(":id/comments")
  addComment(
    @Req() req: AuthedRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body("content") content: string,
    @Body("parentId") parentId?: number,
  ) {
    return this.notices.addComment(viewerOf(req), id, content, parentId ? Number(parentId) : undefined);
  }

  @Post("comments/:commentId/like")
  toggleCommentLike(@Req() req: AuthedRequest, @Param("commentId", ParseIntPipe) commentId: number) {
    return this.notices.toggleCommentLike(viewerOf(req), commentId);
  }

  @Delete("comments/:commentId")
  deleteComment(@Req() req: AuthedRequest, @Param("commentId", ParseIntPipe) commentId: number) {
    return this.notices.deleteComment(viewerOf(req), commentId);
  }
}
