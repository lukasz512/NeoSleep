import type { PoolClient } from "pg";
import { DatabaseError } from "../errors.js";

/** Library items and their versions (NEO-261, migration 074). Files themselves are file_attachment rows. */

export interface LibraryVersionRow {
  item_id: string;
  slug: string;
  title_key: string | null;
  title: string | null;
  subtitle_key: string | null;
  language: string;
  sort_order: number;
  version_id: string | null;
  version_no: number | null;
  static_file: string | null;
  static_cover: string | null;
  file_attachment_id: string | null;
  cover_attachment_id: string | null;
  slides: number | null;
  size_bytes: string | null;
  filename: string | null;
  edition_date: string | null;
  created_at: Date | null;
  uploaded_by_name: string | null;
}

const VERSION_SELECT = `
  i.id AS item_id, i.slug, i.title_key, i.title, i.subtitle_key, i.language, i.sort_order,
  v.id AS version_id, v.version_no, v.static_file, v.static_cover,
  v.file_attachment_id, v.cover_attachment_id, v.slides, v.size_bytes, v.filename,
  to_char(v.edition_date, 'YYYY-MM-DD') AS edition_date, v.created_at,
  NULLIF(trim(coalesce(idn.first_name, '') || ' ' || coalesce(idn.last_name, '')), '') AS uploaded_by_name`;

const VERSION_JOINS = `
  LEFT JOIN users u ON u.id = v.uploaded_by
  LEFT JOIN identities idn ON idn.id = u.identity_id`;

/** Every item with its current version, in display order. */
export async function listLibraryItems(client: PoolClient): Promise<LibraryVersionRow[]> {
  try {
    const { rows } = await client.query<LibraryVersionRow>(
      `SELECT ${VERSION_SELECT}
         FROM library_item i
         LEFT JOIN library_item_version v ON v.id = i.current_version_id
         ${VERSION_JOINS}
        WHERE i.deleted_at IS NULL
        ORDER BY i.sort_order, i.slug`
    );
    return rows;
  } catch (err) {
    throw new DatabaseError("listLibraryItems", err);
  }
}

export async function getLibraryItemBySlug(client: PoolClient, slug: string): Promise<{ id: string; slug: string } | null> {
  try {
    const { rows } = await client.query<{ id: string; slug: string }>("SELECT id, slug FROM library_item WHERE slug = $1 AND deleted_at IS NULL", [slug]);
    return rows[0] ?? null;
  } catch (err) {
    throw new DatabaseError("getLibraryItemBySlug", err);
  }
}

/** All versions of one item, newest first; the current one is flagged. */
export async function listLibraryVersions(client: PoolClient, itemId: string): Promise<(LibraryVersionRow & { is_current: boolean })[]> {
  try {
    const { rows } = await client.query<LibraryVersionRow & { is_current: boolean }>(
      `SELECT ${VERSION_SELECT}, (i.current_version_id = v.id) AS is_current
         FROM library_item_version v
         JOIN library_item i ON i.id = v.item_id
         ${VERSION_JOINS}
        WHERE v.item_id = $1 AND i.deleted_at IS NULL
        ORDER BY v.version_no DESC`,
      [itemId]
    );
    return rows;
  } catch (err) {
    throw new DatabaseError("listLibraryVersions", err);
  }
}

export async function getLibraryVersion(client: PoolClient, versionId: string): Promise<LibraryVersionRow | null> {
  try {
    const { rows } = await client.query<LibraryVersionRow>(
      `SELECT ${VERSION_SELECT}
         FROM library_item_version v
         JOIN library_item i ON i.id = v.item_id
         ${VERSION_JOINS}
        WHERE v.id = $1 AND i.deleted_at IS NULL`,
      [versionId]
    );
    return rows[0] ?? null;
  } catch (err) {
    throw new DatabaseError("getLibraryVersion", err);
  }
}

/** Locks the item row so two simultaneous replaces get distinct version numbers; returns the next one. */
export async function nextLibraryVersionNo(client: PoolClient, itemId: string): Promise<number> {
  try {
    await client.query("SELECT id FROM library_item WHERE id = $1 FOR UPDATE", [itemId]);
    const { rows } = await client.query<{ next: number }>(
      "SELECT coalesce(max(version_no), 0) + 1 AS next FROM library_item_version WHERE item_id = $1",
      [itemId]
    );
    return rows[0]!.next;
  } catch (err) {
    throw new DatabaseError("nextLibraryVersionNo", err);
  }
}

export interface InsertLibraryVersionInput {
  itemId: string;
  versionNo: number;
  fileAttachmentId: string;
  coverAttachmentId: string | null;
  slides: number;
  sizeBytes: number;
  filename: string | null;
  editionDate: string;
  uploadedBy: string;
}

/** Inserts the version and makes it the item's current one. Returns the new version id. */
export async function insertLibraryVersion(client: PoolClient, input: InsertLibraryVersionInput): Promise<string> {
  try {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO library_item_version
         (item_id, version_no, file_attachment_id, cover_attachment_id, slides, size_bytes, filename, edition_date, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [
        input.itemId,
        input.versionNo,
        input.fileAttachmentId,
        input.coverAttachmentId,
        input.slides,
        input.sizeBytes,
        input.filename,
        input.editionDate,
        input.uploadedBy,
      ]
    );
    const id = rows[0]!.id;
    await client.query("UPDATE library_item SET current_version_id = $2 WHERE id = $1", [input.itemId, id]);
    return id;
  } catch (err) {
    throw new DatabaseError("insertLibraryVersion", err);
  }
}

export async function setLibraryCurrentVersion(client: PoolClient, itemId: string, versionId: string): Promise<void> {
  try {
    await client.query("UPDATE library_item SET current_version_id = $2 WHERE id = $1", [itemId, versionId]);
  } catch (err) {
    throw new DatabaseError("setLibraryCurrentVersion", err);
  }
}

/** The stored key of a version's file or cover, or null when the version is a static one or has no cover. */
export async function getLibraryAttachmentPath(
  client: PoolClient,
  versionId: string,
  kind: "file" | "cover"
): Promise<{ path: string | null; staticPath: string | null } | null> {
  try {
    const col = kind === "file" ? "file_attachment_id" : "cover_attachment_id";
    const staticCol = kind === "file" ? "static_file" : "static_cover";
    const { rows } = await client.query<{ path: string | null; static_path: string | null }>(
      `SELECT a.path, v.${staticCol} AS static_path
         FROM library_item_version v
         JOIN library_item i ON i.id = v.item_id
         LEFT JOIN file_attachment a ON a.id = v.${col}
        WHERE v.id = $1 AND i.deleted_at IS NULL`,
      [versionId]
    );
    const row = rows[0];
    return row ? { path: row.path, staticPath: row.static_path } : null;
  } catch (err) {
    throw new DatabaseError("getLibraryAttachmentPath", err);
  }
}

/** Slug from a free-text title: lowercase ascii words joined by "-", at most 60 chars. */
export function slugFromTitle(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "document";
}

/** Creates an empty item (no version yet) with a unique slug; sorts after every existing item. */
export async function createLibraryItem(client: PoolClient, title: string): Promise<{ id: string; slug: string }> {
  try {
    const base = slugFromTitle(title);
    let slug = base;
    for (let n = 2; ; n++) {
      const { rows } = await client.query("SELECT 1 FROM library_item WHERE slug = $1", [slug]);
      if (rows.length === 0) break;
      slug = `${base}-${n}`;
    }
    const { rows } = await client.query<{ id: string; slug: string }>(
      `INSERT INTO library_item (slug, title, language, sort_order)
       VALUES ($1, $2, 'es', (SELECT coalesce(max(sort_order), 0) + 1 FROM library_item))
       RETURNING id, slug`,
      [slug, title]
    );
    return rows[0]!;
  } catch (err) {
    throw new DatabaseError("createLibraryItem", err);
  }
}

export async function renameLibraryItem(client: PoolClient, itemId: string, title: string): Promise<void> {
  try {
    await client.query("UPDATE library_item SET title = $2 WHERE id = $1", [itemId, title]);
  } catch (err) {
    throw new DatabaseError("renameLibraryItem", err);
  }
}

/** Soft delete: the item vanishes for everyone, its files stay in storage. */
export async function softDeleteLibraryItem(client: PoolClient, itemId: string): Promise<void> {
  try {
    await client.query("UPDATE library_item SET deleted_at = now() WHERE id = $1", [itemId]);
  } catch (err) {
    throw new DatabaseError("softDeleteLibraryItem", err);
  }
}
