import { Router, type Router as RouterType, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { routeParam } from "./utils.js";
import { withTenant, tenantSlugFromHost, insertAuditLog, insertFileAttachment } from "../db.js";
import { buildContext } from "../context/TenantContext.js";
import type { PoolClient } from "pg";
import {
  createLibraryItem,
  renameLibraryItem,
  softDeleteLibraryItem,
  getLibraryAttachmentPath,
  getLibraryItemBySlug,
  getLibraryVersion,
  insertLibraryVersion,
  listLibraryItems,
  listLibraryVersions,
  nextLibraryVersionNo,
  setLibraryCurrentVersion,
  type LibraryVersionRow,
} from "../db/library.js";
import {
  LIBRARY_BUCKET,
  getLibraryObject,
  libraryObjectKey,
  putLibraryObject,
  removeLibraryObject,
  signLibraryFileToken,
  verifyLibraryFileToken,
  type LibraryFileKind,
} from "../services/libraryStorage.js";

/**
 * Library (NEO-261): the files shown on Resources. Everyone signed in reads the
 * current version; only admin and manager replace a file, look at the history
 * or restore an older version. Bytes are served through a signed, expiring
 * token because an <img> or a PDF tab cannot send the bearer header.
 */
export const libraryRouter: RouterType = Router();

const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_COVER_BYTES = 2 * 1024 * 1024;
const MAX_SLIDES = 2000;
const MAX_TITLE = 120;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PDF_BYTES, files: 2 } });

const PDF_MAGIC = Buffer.from("%PDF-");
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

function parseUpload(req: Request, res: Response, next: NextFunction): void {
  upload.fields([
    { name: "pdf", maxCount: 1 },
    { name: "cover", maxCount: 1 },
  ])(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(new ValidationError(err.code === "LIMIT_FILE_SIZE" ? "pdf is larger than 25 MB" : `invalid upload: ${err.message}`, "pdf"));
      return;
    }
    next(err);
  });
}

function startsWith(bytes: Buffer, magic: Buffer): boolean {
  return bytes.length >= magic.length && bytes.subarray(0, magic.length).equals(magic);
}

function bodyText(body: unknown, name: string): string {
  const value = body && typeof body === "object" ? (body as Record<string, unknown>)[name] : undefined;
  return typeof value === "string" ? value.trim() : "";
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function safeFilename(name: string | undefined): string | null {
  const cleaned = (name ?? "").replace(/[\\/\r\n"]/g, "_").trim().slice(0, 200);
  return cleaned || null;
}

interface FileUrl {
  source: "static" | "stored";
  url: string;
}

function fileUrl(row: LibraryVersionRow, kind: LibraryFileKind): FileUrl | null {
  const staticPath = kind === "file" ? row.static_file : row.static_cover;
  if (staticPath) return { source: "static", url: `/${staticPath}` };
  const attachmentId = kind === "file" ? row.file_attachment_id : row.cover_attachment_id;
  if (!attachmentId || !row.version_id) return null;
  const token = signLibraryFileToken(row.version_id, kind);
  return { source: "stored", url: `/api/v1/library/files/${row.version_id}/${kind}?t=${encodeURIComponent(token)}` };
}

function toDto(row: LibraryVersionRow) {
  return {
    id: row.slug,
    titleKey: row.title_key,
    title: row.title,
    subtitleKey: row.subtitle_key,
    language: row.language,
    versionId: row.version_id,
    versionNo: row.version_no,
    slides: row.slides,
    editionDate: row.edition_date,
    file: fileUrl(row, "file"),
    cover: fileUrl(row, "cover"),
  };
}

function toVersionDto(row: LibraryVersionRow & { is_current: boolean }) {
  return {
    versionId: row.version_id,
    versionNo: row.version_no,
    isCurrent: row.is_current,
    slides: row.slides,
    editionDate: row.edition_date,
    sizeBytes: row.size_bytes === null ? null : Number(row.size_bytes),
    filename: row.filename,
    uploadedAt: row.created_at,
    uploadedBy: row.uploaded_by_name,
    file: fileUrl(row, "file"),
    cover: fileUrl(row, "cover"),
  };
}

// GET /api/v1/library/items — every item with its current version
libraryRouter.get(
  "/library/items",
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const slug = tenantSlugFromHost(req.hostname);
    const rows = await withTenant(slug, (client) => listLibraryItems(client));
    res.json({ items: rows.map(toDto) });
  })
);

interface ParsedUpload {
  pdf: Express.Multer.File;
  cover: Express.Multer.File | undefined;
  slides: number;
  editionDate: string;
}

function parseUploadBody(req: Request): ParsedUpload {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
  const pdf = files.pdf?.[0];
  const cover = files.cover?.[0];
  if (!pdf || pdf.buffer.length === 0) throw new ValidationError("pdf is required", "pdf");
  if (!startsWith(pdf.buffer, PDF_MAGIC)) throw new ValidationError("pdf must be a PDF file", "pdf");
  if (cover) {
    if (cover.buffer.length === 0 || !startsWith(cover.buffer, JPEG_MAGIC)) throw new ValidationError("cover must be a JPEG image", "cover");
    if (cover.buffer.length > MAX_COVER_BYTES) throw new ValidationError("cover is larger than 2 MB", "cover");
  }
  const slides = Number(bodyText(req.body, "slides"));
  if (!Number.isInteger(slides) || slides < 1 || slides > MAX_SLIDES) throw new ValidationError(`slides must be 1-${MAX_SLIDES}`, "slides");
  const editionRaw = bodyText(req.body, "editionDate");
  if (editionRaw && !/^\d{4}-\d{2}-\d{2}$/.test(editionRaw)) throw new ValidationError("editionDate must be YYYY-MM-DD", "editionDate");
  return { pdf, cover, slides, editionDate: editionRaw || todayUtc() };
}

function parseTitle(value: string): string {
  if (!value) throw new ValidationError("title is required", "title");
  if (value.length > MAX_TITLE) throw new ValidationError(`title must be at most ${MAX_TITLE} characters`, "title");
  return value;
}

/** Writes the PDF (and cover) to storage, records them and makes the new version current. Pushes written keys so the caller can clean up. */
async function storeVersion(
  client: PoolClient,
  tenant: string,
  item: { id: string; slug: string },
  upload: ParsedUpload,
  userId: string,
  written: string[]
): Promise<{ versionId: string; versionNo: number }> {
  const { pdf, cover, slides, editionDate } = upload;
  const versionNo = await nextLibraryVersionNo(client, item.id);

  const fileKey = libraryObjectKey(tenant, item.slug, versionNo, "file");
  await putLibraryObject(fileKey, pdf.buffer, "application/pdf");
  written.push(fileKey);
  const fileRow = await insertFileAttachment(client, {
    entity_type: "library_item_version",
    entity_id: item.id,
    url: `library/${fileKey}`,
    bucket: LIBRARY_BUCKET,
    path: fileKey,
    filename: safeFilename(pdf.originalname),
    mime_type: "application/pdf",
    size_bytes: pdf.buffer.length,
    uploaded_by: userId,
  });

  let coverAttachmentId: string | null = null;
  if (cover) {
    const coverKey = libraryObjectKey(tenant, item.slug, versionNo, "cover");
    await putLibraryObject(coverKey, cover.buffer, "image/jpeg");
    written.push(coverKey);
    const coverRow = await insertFileAttachment(client, {
      entity_type: "library_item_version",
      entity_id: item.id,
      url: `library/${coverKey}`,
      bucket: LIBRARY_BUCKET,
      path: coverKey,
      filename: "cover.jpg",
      mime_type: "image/jpeg",
      size_bytes: cover.buffer.length,
      uploaded_by: userId,
    });
    coverAttachmentId = coverRow.id;
  }

  const versionId = await insertLibraryVersion(client, {
    itemId: item.id,
    versionNo,
    fileAttachmentId: fileRow.id,
    coverAttachmentId,
    slides,
    sizeBytes: pdf.buffer.length,
    filename: safeFilename(pdf.originalname),
    editionDate,
    uploadedBy: userId,
  });
  await insertAuditLog(client, {
    user_id: userId,
    action: "create",
    entity_type: "library_item_version",
    entity_id: versionId,
    metadata: { item: item.slug, versionNo, slides, sizeBytes: pdf.buffer.length },
  });
  return { versionId, versionNo };
}

async function currentDto(client: PoolClient, slug: string) {
  const current = (await listLibraryItems(client)).find((r) => r.slug === slug);
  if (!current) throw new NotFoundError("Library item not found");
  return toDto(current);
}

// POST /api/v1/library/items — add a new document with its first version (admin, manager)
libraryRouter.post(
  "/library/items",
  requireAuth,
  requireRole("admin", "manager"),
  parseUpload,
  asyncHandler(async (req: Request, res: Response) => {
    const title = parseTitle(bodyText(req.body, "title"));
    const upload = parseUploadBody(req);
    const tenant = tenantSlugFromHost(req.hostname);
    const written: string[] = [];
    try {
      const dto = await withTenant(tenant, async (client) => {
        const ctx = await buildContext(req, client, tenant);
        const item = await createLibraryItem(client, title);
        await storeVersion(client, tenant, item, upload, ctx.user.id, written);
        await insertAuditLog(client, {
          user_id: ctx.user.id,
          action: "create",
          entity_type: "library_item",
          entity_id: item.id,
          metadata: { item: item.slug, title },
        });
        return currentDto(client, item.slug);
      });
      res.status(201).json({ item: dto });
    } catch (err) {
      await Promise.all(written.map((key) => removeLibraryObject(key)));
      throw err;
    }
  })
);

// PATCH /api/v1/library/items/:slug — rename (admin, manager)
libraryRouter.patch(
  "/library/items/:slug",
  requireAuth,
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const title = parseTitle(bodyText(req.body, "title"));
    const tenant = tenantSlugFromHost(req.hostname);
    const itemSlug = routeParam(req, "slug") ?? "";
    const dto = await withTenant(tenant, async (client) => {
      const ctx = await buildContext(req, client, tenant);
      const item = await getLibraryItemBySlug(client, itemSlug);
      if (!item) throw new NotFoundError("Library item not found");
      await renameLibraryItem(client, item.id, title);
      await insertAuditLog(client, {
        user_id: ctx.user.id,
        action: "update",
        entity_type: "library_item",
        entity_id: item.id,
        metadata: { item: item.slug, title },
      });
      return currentDto(client, item.slug);
    });
    res.json({ item: dto });
  })
);

// DELETE /api/v1/library/items/:slug — soft delete; the files stay in storage (admin, manager)
libraryRouter.delete(
  "/library/items/:slug",
  requireAuth,
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const tenant = tenantSlugFromHost(req.hostname);
    const itemSlug = routeParam(req, "slug") ?? "";
    await withTenant(tenant, async (client) => {
      const ctx = await buildContext(req, client, tenant);
      const item = await getLibraryItemBySlug(client, itemSlug);
      if (!item) throw new NotFoundError("Library item not found");
      await softDeleteLibraryItem(client, item.id);
      await insertAuditLog(client, {
        user_id: ctx.user.id,
        action: "delete",
        entity_type: "library_item",
        entity_id: item.id,
        metadata: { item: item.slug },
      });
    });
    res.status(204).end();
  })
);

// POST /api/v1/library/items/:slug/versions — replace the file (admin, manager)
libraryRouter.post(
  "/library/items/:slug/versions",
  requireAuth,
  requireRole("admin", "manager"),
  parseUpload,
  asyncHandler(async (req: Request, res: Response) => {
    const upload = parseUploadBody(req);
    const tenant = tenantSlugFromHost(req.hostname);
    const itemSlug = routeParam(req, "slug") ?? "";
    const written: string[] = [];
    try {
      const dto = await withTenant(tenant, async (client) => {
        const ctx = await buildContext(req, client, tenant);
        const item = await getLibraryItemBySlug(client, itemSlug);
        if (!item) throw new NotFoundError("Library item not found");
        await storeVersion(client, tenant, item, upload, ctx.user.id, written);
        return currentDto(client, item.slug);
      });
      res.status(201).json({ item: dto });
    } catch (err) {
      await Promise.all(written.map((key) => removeLibraryObject(key)));
      throw err;
    }
  })
);

// GET /api/v1/library/items/:slug/versions — history (admin, manager)
libraryRouter.get(
  "/library/items/:slug/versions",
  requireAuth,
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const tenant = tenantSlugFromHost(req.hostname);
    const itemSlug = routeParam(req, "slug") ?? "";
    const versions = await withTenant(tenant, async (client) => {
      const item = await getLibraryItemBySlug(client, itemSlug);
      if (!item) throw new NotFoundError("Library item not found");
      return listLibraryVersions(client, item.id);
    });
    res.json({ versions: versions.map(toVersionDto) });
  })
);

// POST /api/v1/library/items/:slug/versions/:versionId/restore — make an older version current (admin, manager).
// The undo toast after a replace uses this too.
libraryRouter.post(
  "/library/items/:slug/versions/:versionId/restore",
  requireAuth,
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const tenant = tenantSlugFromHost(req.hostname);
    const itemSlug = routeParam(req, "slug") ?? "";
    const versionId = routeParam(req, "versionId") ?? "";
    const dto = await withTenant(tenant, async (client) => {
      const ctx = await buildContext(req, client, tenant);
      const item = await getLibraryItemBySlug(client, itemSlug);
      if (!item) throw new NotFoundError("Library item not found");
      const version = /^[0-9a-f-]{36}$/i.test(versionId) ? await getLibraryVersion(client, versionId) : null;
      if (!version || version.item_id !== item.id) throw new NotFoundError("Version not found");
      await setLibraryCurrentVersion(client, item.id, versionId);
      await insertAuditLog(client, {
        user_id: ctx.user.id,
        action: "update",
        entity_type: "library_item",
        entity_id: item.id,
        metadata: { item: item.slug, restoredVersionNo: version.version_no },
      });
      const current = (await listLibraryItems(client)).find((r) => r.slug === item.slug);
      if (!current) throw new NotFoundError("Library item not found");
      return toDto(current);
    });
    res.json({ item: dto });
  })
);

// GET /api/v1/library/files/:versionId/:kind?t=… — the bytes, behind a signed token (no bearer header needed)
libraryRouter.get(
  "/library/files/:versionId/:kind",
  asyncHandler(async (req: Request, res: Response) => {
    const versionId = routeParam(req, "versionId") ?? "";
    const kindRaw = routeParam(req, "kind");
    const token = typeof req.query.t === "string" ? req.query.t : "";
    if (kindRaw !== "file" && kindRaw !== "cover") throw new NotFoundError("File not found");
    if (!verifyLibraryFileToken(versionId, kindRaw, token)) throw new NotFoundError("File not found");

    const tenant = tenantSlugFromHost(req.hostname);
    const located = await withTenant(tenant, (client) => getLibraryAttachmentPath(client, versionId, kindRaw));
    if (!located?.path) throw new NotFoundError("File not found");

    const bytes = await getLibraryObject(located.path);
    res.setHeader("Content-Type", kindRaw === "file" ? "application/pdf" : "image/jpeg");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "private, max-age=300");
    res.send(Buffer.from(bytes));
  })
);
