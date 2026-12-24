import { BadRequestException, ForbiddenException, Injectable, NotFoundException, PayloadTooLargeException } from "@nestjs/common";
import { existsSync, mkdirSync, renameSync, unlinkSync } from "fs";
import * as path from "path";
import { randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";

/** "My Files" limits (agreed with the business). */
export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file
export const QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB per employee
export const MAX_FILES_PER_UPLOAD = 20;

/** Admin roles see and manage everyone's files. */
const ADMIN = ["super_admin", "director", "hr"];

const uploadRoot = () => path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));
export const driveTmpDir = () => path.join(uploadRoot(), "drive", "_tmp");
const ownerDir = (ownerId: number) => path.join(uploadRoot(), "drive", String(ownerId));

export type Viewer = { sub: number; role: string };
export type Uploaded = { path: string; originalname: string; mimetype: string; size: number };

function cleanName(raw: unknown, what: string) {
  const name = String(raw ?? "").replace(/[\\/\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  if (!name) throw new BadRequestException(`${what} name is required`);
  if (name.length > 200) throw new BadRequestException(`${what} name is too long (max 200 characters)`);
  return name;
}

/** Browsers send multipart file names as UTF-8 bytes that multer reads as latin1. */
function fixUploadName(n: string) {
  try {
    const fixed = Buffer.from(n, "latin1").toString("utf8");
    return fixed.includes("\uFFFD") ? n : fixed;
  } catch {
    return n;
  }
}

function safeUnlink(p: string) {
  try { if (existsSync(p)) unlinkSync(p); } catch { /* already gone */ }
}

@Injectable()
export class DriveService {
  constructor(private prisma: PrismaService) {}

  // ─── Who may see / change whose files ──────────────────────────────────────

  /** Employee: own files. HOD: own department. Admin (Super admin, Director, HR): everyone. */
  private async assertCanManage(viewer: Viewer, ownerId: number) {
    if (viewer.sub === ownerId || ADMIN.includes(viewer.role)) return;
    if (viewer.role === "hod") {
      const [me, owner] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: viewer.sub }, select: { departmentId: true } }),
        this.prisma.user.findUnique({ where: { id: ownerId }, select: { departmentId: true } }),
      ]);
      if (me?.departmentId && me.departmentId === owner?.departmentId) return;
    }
    throw new ForbiddenException("You cannot open this person's files");
  }

  private async usage(ownerId: number) {
    const r = await this.prisma.driveFile.aggregate({ where: { ownerId }, _sum: { size: true }, _count: true });
    return { used: r._sum.size ?? 0, files: r._count, limit: QUOTA_BYTES };
  }

  private async folderOf(ownerId: number, folderId: number | null | undefined) {
    if (!folderId) return null;
    const f = await this.prisma.driveFolder.findUnique({ where: { id: folderId } });
    if (!f || f.ownerId !== ownerId) throw new NotFoundException("Folder not found");
    return f;
  }

  // ─── People list (whose files I can open) ──────────────────────────────────

  async people(viewer: Viewer) {
    const me = await this.prisma.user.findUnique({ where: { id: viewer.sub }, select: { departmentId: true } });
    const where = ADMIN.includes(viewer.role)
      ? { status: "active" as const }
      : viewer.role === "hod" && me?.departmentId
        ? { status: "active" as const, departmentId: me.departmentId }
        : { id: viewer.sub };
    const users = await this.prisma.user.findMany({
      where,
      select: { id: true, name: true, username: true, designation: true, role: true, department: { select: { name: true } } },
      orderBy: { name: "asc" },
    });
    const sums = await this.prisma.driveFile.groupBy({
      by: ["ownerId"],
      where: { ownerId: { in: users.map((u) => u.id) } },
      _sum: { size: true },
      _count: true,
    });
    const byOwner = new Map(sums.map((s) => [s.ownerId, s]));
    return users
      .map((u) => ({ ...u, department: u.department?.name ?? null, used: byOwner.get(u.id)?._sum.size ?? 0, files: byOwner.get(u.id)?._count ?? 0 }))
      .sort((a, b) => Number(b.id === viewer.sub) - Number(a.id === viewer.sub));
  }

  // ─── Browse ────────────────────────────────────────────────────────────────

  async list(viewer: Viewer, ownerId: number, folderId?: number | null) {
    await this.assertCanManage(viewer, ownerId);
    const folder = await this.folderOf(ownerId, folderId);
    const parentId = folder?.id ?? null;

    const [owner, folders, files, usage] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: ownerId }, select: { id: true, name: true } }),
      this.prisma.driveFolder.findMany({
        where: { ownerId, parentId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, createdAt: true, updatedAt: true, _count: { select: { files: true, children: true } } },
      }),
      this.prisma.driveFile.findMany({
        where: { ownerId, folderId: parentId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, size: true, mime: true, createdAt: true, updatedAt: true },
      }),
      this.usage(ownerId),
    ]);
    if (!owner) throw new NotFoundException("User not found");

    // Breadcrumb from the root down to this folder.
    const crumbs: { id: number; name: string }[] = [];
    let cur = folder;
    while (cur) {
      crumbs.unshift({ id: cur.id, name: cur.name });
      cur = cur.parentId ? await this.prisma.driveFolder.findUnique({ where: { id: cur.parentId } }) : null;
    }

    return {
      owner,
      folder: folder ? { id: folder.id, name: folder.name, parentId: folder.parentId } : null,
      breadcrumb: crumbs,
      folders: folders.map(({ _count, ...f }) => ({ ...f, items: _count.files + _count.children })),
      files,
      usage,
      limits: { maxFileBytes: MAX_FILE_BYTES, quotaBytes: QUOTA_BYTES },
    };
  }

  // ─── Folders ───────────────────────────────────────────────────────────────

  async createFolder(viewer: Viewer, ownerId: number, parentId: number | null, rawName: unknown) {
    await this.assertCanManage(viewer, ownerId);
    await this.folderOf(ownerId, parentId);
    return this.prisma.driveFolder.create({ data: { ownerId, parentId: parentId || null, name: cleanName(rawName, "Folder") } });
  }

  async renameFolder(viewer: Viewer, id: number, rawName: unknown) {
    const f = await this.prisma.driveFolder.findUnique({ where: { id } });
    if (!f) throw new NotFoundException("Folder not found");
    await this.assertCanManage(viewer, f.ownerId);
    return this.prisma.driveFolder.update({ where: { id }, data: { name: cleanName(rawName, "Folder") } });
  }

  /** Deletes the folder, every folder inside it, and all their files (from disk too). */
  async deleteFolder(viewer: Viewer, id: number) {
    const f = await this.prisma.driveFolder.findUnique({ where: { id } });
    if (!f) throw new NotFoundException("Folder not found");
    await this.assertCanManage(viewer, f.ownerId);

    const ids = [id];
    for (let i = 0; i < ids.length; i++) {
      const kids = await this.prisma.driveFolder.findMany({ where: { parentId: ids[i] }, select: { id: true } });
      ids.push(...kids.map((k) => k.id));
    }
    const files = await this.prisma.driveFile.findMany({ where: { folderId: { in: ids } }, select: { storageName: true } });
    await this.prisma.driveFolder.delete({ where: { id } }); // cascades to sub-folders and file rows
    for (const file of files) safeUnlink(path.join(ownerDir(f.ownerId), file.storageName));
    return { ok: true, deletedFiles: files.length, deletedFolders: ids.length };
  }

  // ─── Files ─────────────────────────────────────────────────────────────────

  async upload(viewer: Viewer, ownerId: number, folderId: number | null, uploads: Uploaded[]) {
    try {
      if (!uploads?.length) throw new BadRequestException("Choose at least one file");
      await this.assertCanManage(viewer, ownerId);
      await this.folderOf(ownerId, folderId);
      const big = uploads.find((u) => u.size > MAX_FILE_BYTES);
      if (big) throw new PayloadTooLargeException(`"${fixUploadName(big.originalname)}" is larger than 20 MB`);
      const { used } = await this.usage(ownerId);
      const adding = uploads.reduce((n, u) => n + u.size, 0);
      if (used + adding > QUOTA_BYTES) {
        const leftMb = Math.max(0, (QUOTA_BYTES - used) / 1024 / 1024);
        throw new PayloadTooLargeException(`Not enough space: only ${leftMb.toFixed(1)} MB left of 1 GB`);
      }

      const dir = ownerDir(ownerId);
      mkdirSync(dir, { recursive: true });
      const created = [];
      for (const u of uploads) {
        const storageName = `${Date.now()}-${randomBytes(8).toString("hex")}`;
        renameSync(u.path, path.join(dir, storageName));
        created.push(await this.prisma.driveFile.create({
          data: {
            ownerId, folderId: folderId || null, uploadedById: viewer.sub, storageName,
            name: cleanName(fixUploadName(u.originalname), "File"),
            size: u.size, mime: u.mimetype || "application/octet-stream",
          },
          select: { id: true, name: true, size: true, mime: true, createdAt: true, updatedAt: true },
        }));
      }
      return created;
    } finally {
      for (const u of uploads ?? []) safeUnlink(u.path); // temp copies left after an error
    }
  }

  async renameFile(viewer: Viewer, id: number, rawName: unknown) {
    const f = await this.prisma.driveFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException("File not found");
    await this.assertCanManage(viewer, f.ownerId);
    return this.prisma.driveFile.update({
      where: { id }, data: { name: cleanName(rawName, "File") },
      select: { id: true, name: true, size: true, mime: true, createdAt: true, updatedAt: true },
    });
  }

  async deleteFile(viewer: Viewer, id: number) {
    const f = await this.prisma.driveFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException("File not found");
    await this.assertCanManage(viewer, f.ownerId);
    await this.prisma.driveFile.delete({ where: { id } });
    safeUnlink(path.join(ownerDir(f.ownerId), f.storageName));
    return { ok: true };
  }

  /** Where the bytes are, after the permission check. */
  async fileForDownload(viewer: Viewer, id: number) {
    const f = await this.prisma.driveFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException("File not found");
    await this.assertCanManage(viewer, f.ownerId);
    const full = path.join(ownerDir(f.ownerId), f.storageName);
    if (!existsSync(full)) throw new NotFoundException("File is missing on the server");
    return { full, name: f.name, mime: f.mime, size: f.size };
  }
}
