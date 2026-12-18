import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SESSION_SECRET, SUPABASE_SERVICE_KEY, SUPABASE_URL } from "../env.js";
import { PartnerServiceError } from "../errors.js";

/**
 * File storage for the library module (NEO-261). Production keeps objects in a
 * private Supabase Storage bucket; every other environment (dev, CI, tests) uses
 * a local directory, because CI has no Supabase. Bytes only ever leave through
 * the token-gated route in routes/library.ts: the PWA and the API can sit on
 * different origins, and an <img> or a PDF tab cannot send a bearer header.
 */

export const LIBRARY_BUCKET: string = process.env.SUPABASE_LIBRARY_BUCKET ?? "library";

const LOCAL_DIR: string = process.env.LIBRARY_LOCAL_DIR ?? path.resolve(process.cwd(), ".library-data");

export type LibraryFileKind = "file" | "cover";

/** Storage keys are built here, never from user input (the filename is only metadata). */
export function libraryObjectKey(tenantSlug: string, itemSlug: string, versionNo: number, kind: LibraryFileKind): string {
  return `${tenantSlug}/${itemSlug}/v${versionNo}-${kind === "file" ? "file.pdf" : "cover.jpg"}`;
}

function useSupabase(): boolean {
  return process.env.NODE_ENV === "production";
}

let supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    throw new PartnerServiceError("supabase-storage", "not configured — set SUPABASE_URL and SUPABASE_SERVICE_KEY");
  }
  if (!supabase) {
    try {
      supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
    } catch (err) {
      throw new PartnerServiceError("supabase-storage", `client init failed: ${err instanceof Error ? err.message : String(err)}`, err);
    }
  }
  return supabase;
}

function localPath(key: string): string {
  const resolved = path.resolve(LOCAL_DIR, key);
  if (!resolved.startsWith(path.resolve(LOCAL_DIR) + path.sep)) {
    throw new PartnerServiceError("library-storage", "invalid object key");
  }
  return resolved;
}

let bucketReady = false;

/** Creates the private bucket on first use, so a fresh Supabase project needs no manual step. */
async function ensureBucket(storage: SupabaseClient["storage"]): Promise<void> {
  if (bucketReady) return;
  const { error } = await storage.createBucket(LIBRARY_BUCKET, { public: false });
  if (error && !/already exists|duplicate/i.test(error.message)) {
    throw new PartnerServiceError("supabase-storage", `bucket create failed: ${error.message}`, error);
  }
  bucketReady = true;
}

export async function putLibraryObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  if (!useSupabase()) {
    const target = localPath(key);
    // Owner-only, inside the app's own gitignored dir (not the shared OS temp dir).
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, bytes, { mode: 0o600 });
    return;
  }
  const storage = getSupabase().storage;
  await ensureBucket(storage);
  const { error } = await storage.from(LIBRARY_BUCKET).upload(key, bytes, { contentType, upsert: true });
  if (error) throw new PartnerServiceError("supabase-storage", `upload failed: ${error.message}`, error);
}

export async function getLibraryObject(key: string): Promise<Uint8Array> {
  if (!useSupabase()) {
    try {
      return new Uint8Array(await readFile(localPath(key)));
    } catch (err) {
      throw new PartnerServiceError("library-storage", `read failed: ${err instanceof Error ? err.message : String(err)}`, err);
    }
  }
  const { data, error } = await getSupabase().storage.from(LIBRARY_BUCKET).download(key);
  if (error || !data) throw new PartnerServiceError("supabase-storage", `download failed: ${error?.message ?? "unknown error"}`, error);
  return new Uint8Array(await data.arrayBuffer());
}

/** Best-effort cleanup when the DB row that should reference the object couldn't be written. */
export async function removeLibraryObject(key: string): Promise<void> {
  try {
    if (!useSupabase()) {
      await rm(localPath(key), { force: true });
      return;
    }
    await getSupabase().storage.from(LIBRARY_BUCKET).remove([key]);
  } catch (err) {
    console.error("[library] removeLibraryObject failed:", err instanceof Error ? err.message : String(err));
  }
}

// --- signed, expiring file tokens -------------------------------------------

export const FILE_TOKEN_TTL_SECONDS = 15 * 60;

function sign(versionId: string, kind: LibraryFileKind, exp: number): string {
  return createHmac("sha256", SESSION_SECRET).update(`library:${versionId}:${kind}:${exp}`).digest("base64url");
}

/** "<exp>.<signature>" — covers the version, the kind and the expiry, so a token for one file opens nothing else. */
export function signLibraryFileToken(versionId: string, kind: LibraryFileKind, now: number = Date.now()): string {
  const exp = Math.floor(now / 1000) + FILE_TOKEN_TTL_SECONDS;
  return `${exp}.${sign(versionId, kind, exp)}`;
}

export function verifyLibraryFileToken(versionId: string, kind: LibraryFileKind, token: string, now: number = Date.now()): boolean {
  const [expRaw, signature] = token.split(".");
  const exp = Number(expRaw);
  if (!signature || !Number.isInteger(exp) || exp * 1000 < now) return false;
  const expected = Buffer.from(sign(versionId, kind, exp));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
