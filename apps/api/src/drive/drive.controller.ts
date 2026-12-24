import {
  Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req, Res, UploadedFiles, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { createReadStream, mkdirSync } from "fs";
import { randomBytes } from "crypto";
import type { Response } from "express";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { DriveService, MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD, driveTmpDir, type Uploaded } from "./drive.service";

/** Files stream to a temp folder; the service checks size, quota and access, then moves them. */
const uploadInterceptor = FilesInterceptor("files", MAX_FILES_PER_UPLOAD, {
  storage: diskStorage({
    destination: (_req, _file, cb) => {
      const dir = driveTmpDir();
      try { mkdirSync(dir, { recursive: true }); cb(null, dir); } catch (e) { cb(e as Error, dir); }
    },
    filename: (_req, _file, cb) => cb(null, `${Date.now()}-${randomBytes(8).toString("hex")}`),
  }),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES_PER_UPLOAD },
});

const num = (v: unknown) => (v === undefined || v === null || v === "" || v === "null" ? null : Number(v));
const INLINE = /^(application\/pdf|image\/|text\/plain|video\/|audio\/)/;

@Controller("drive")
@UseGuards(JwtAuthGuard)
export class DriveController {
  constructor(private drive: DriveService) {}

  /** People whose files I can open (me first). */
  @Get("people")
  people(@Req() req: AuthedRequest) {
    return this.drive.people(req.user);
  }

  /** Folders + files in one folder (root when folderId is empty). ownerId defaults to me. */
  @Get()
  list(@Req() req: AuthedRequest, @Query("ownerId") ownerId?: string, @Query("folderId") folderId?: string) {
    return this.drive.list(req.user, num(ownerId) ?? req.user.sub, num(folderId));
  }

  @Post("folders")
  createFolder(@Req() req: AuthedRequest, @Body() body: { name?: string; parentId?: number | null; ownerId?: number }) {
    return this.drive.createFolder(req.user, num(body?.ownerId) ?? req.user.sub, num(body?.parentId), body?.name);
  }

  @Patch("folders/:id")
  renameFolder(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number, @Body("name") name: string) {
    return this.drive.renameFolder(req.user, id, name);
  }

  @Delete("folders/:id")
  deleteFolder(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.drive.deleteFolder(req.user, id);
  }

  /** multipart: files[] (+ ownerId, folderId as fields) */
  @Post("files")
  @UseInterceptors(uploadInterceptor)
  upload(@Req() req: AuthedRequest, @UploadedFiles() files: Uploaded[], @Body() body: { ownerId?: string; folderId?: string }) {
    return this.drive.upload(req.user, num(body?.ownerId) ?? req.user.sub, num(body?.folderId), files ?? []);
  }

  @Patch("files/:id")
  renameFile(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number, @Body("name") name: string) {
    return this.drive.renameFile(req.user, id, name);
  }

  @Delete("files/:id")
  deleteFile(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number) {
    return this.drive.deleteFile(req.user, id);
  }

  /** ?inline=1 opens PDFs/images in the browser; otherwise it downloads. */
  @Get("files/:id/download")
  async download(@Req() req: AuthedRequest, @Param("id", ParseIntPipe) id: number, @Query("inline") inline: string, @Res() res: Response) {
    const f = await this.drive.fileForDownload(req.user, id);
    const disposition = inline === "1" && INLINE.test(f.mime) ? "inline" : "attachment";
    res.set({
      "Content-Type": f.mime || "application/octet-stream",
      "Content-Length": String(f.size),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
    createReadStream(f.full).pipe(res);
  }
}
