import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";
import { signLibraryFileToken } from "../services/libraryStorage.js";
import type { StaffRole } from "../db/users.js";
import { ensureLibrarySeed } from "../testing/libraryFixture.js";

/**
 * Library API (NEO-261) through the real Express stack and real Postgres:
 * replace a Resources file, undo, history, role limits, upload refusals and the
 * signed file route. Files go to the local-disk driver outside production.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const BASE = "/api/v1/library";

async function staff(role: StaffRole): Promise<{ id: string; auth: string }> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-lib-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(client, email, "QA", "Library", role, hash, false);
    return { id: user!.id, auth: `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}` };
  });
}

const pdfBytes = (tag: string): Buffer => Buffer.from(`%PDF-1.4\n% ${tag}\n%%EOF\n`);
const jpegBytes = (): Buffer => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

interface ItemDto {
  id: string;
  versionId: string;
  versionNo: number;
  slides: number;
  editionDate: string | null;
  file: { source: string; url: string } | null;
  cover: { source: string; url: string } | null;
}

async function listItems(auth: string): Promise<ItemDto[]> {
  const res = await request(app).get(`${BASE}/items`).set("Authorization", auth);
  expect(res.status).toBe(200);
  return res.body.items as ItemDto[];
}

function replace(auth: string, slug: string, fields: { pdf?: Buffer; cover?: Buffer; slides?: string; filename?: string }) {
  const req = request(app).post(`${BASE}/items/${slug}/versions`).set("Authorization", auth);
  if (fields.pdf) req.attach("pdf", fields.pdf, { filename: fields.filename ?? "new.pdf", contentType: "application/pdf" });
  if (fields.cover) req.attach("cover", fields.cover, { filename: "cover.jpg", contentType: "image/jpeg" });
  if (fields.slides !== undefined) req.field("slides", fields.slides);
  return req;
}

describe("library API", () => {
  beforeAll(() => ensureLibrarySeed(TENANT_SLUG));

  it("@NEO-261 AC7 serves the two seeded PDFs from data, as static files", async () => {
    const rep = await staff("rep");
    const items = await listItems(rep.auth);
    const ids = items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["protocolo-atencion", "guia-uso"]));
    const protocol = items.find((i) => i.id === "protocolo-atencion")!;
    expect(protocol.slides).toBe(24);
    expect(protocol.file).toEqual({ source: "static", url: "/files/protocolo-atencion-neosleep.pdf" });
    expect(protocol.cover?.source).toBe("static");
  });

  it("@NEO-261 AC1 a manager replaces a file; the cover, slides and date change and a rep sees them after a reload", async () => {
    const manager = await staff("manager");
    const rep = await staff("rep");
    const res = await replace(manager.auth, "guia-uso", { pdf: pdfBytes("v-new"), cover: jpegBytes(), slides: "7" });
    expect(res.status).toBe(201);
    expect(res.body.item).toMatchObject({ id: "guia-uso", slides: 7 });
    expect(res.body.item.versionNo).toBeGreaterThan(1);
    expect(res.body.item.editionDate).toBe(new Date().toISOString().slice(0, 10));

    const seenByRep = (await listItems(rep.auth)).find((i) => i.id === "guia-uso")!;
    expect(seenByRep.slides).toBe(7);
    expect(seenByRep.file?.source).toBe("stored");
    expect(seenByRep.cover?.source).toBe("stored");
  });

  it("@NEO-261 AC2 restoring the previous version undoes a replace", async () => {
    const admin = await staff("admin");
    const before = (await listItems(admin.auth)).find((i) => i.id === "protocolo-atencion")!;
    const up = await replace(admin.auth, "protocolo-atencion", { pdf: pdfBytes("undo-me"), slides: "3" });
    expect(up.status).toBe(201);
    expect((await listItems(admin.auth)).find((i) => i.id === "protocolo-atencion")!.slides).toBe(3);

    const undo = await request(app).post(`${BASE}/items/protocolo-atencion/versions/${before.versionId}/restore`).set("Authorization", admin.auth);
    expect(undo.status).toBe(200);
    const after = (await listItems(admin.auth)).find((i) => i.id === "protocolo-atencion")!;
    expect(after.versionId).toBe(before.versionId);
    expect(after.slides).toBe(24);
  });

  it("@NEO-261 AC3 history lists every version newest first, flags the current one and restore switches it", async () => {
    const manager = await staff("manager");
    await replace(manager.auth, "guia-uso", { pdf: pdfBytes("h1"), slides: "4" });
    await replace(manager.auth, "guia-uso", { pdf: pdfBytes("h2"), slides: "5" });
    const hist = await request(app).get(`${BASE}/items/guia-uso/versions`).set("Authorization", manager.auth);
    expect(hist.status).toBe(200);
    const versions = hist.body.versions as { versionId: string; versionNo: number; isCurrent: boolean; slides: number; uploadedBy: string | null }[];
    expect(versions.length).toBeGreaterThanOrEqual(3);
    expect(versions[0]!.isCurrent).toBe(true);
    expect(versions[0]!.slides).toBe(5);
    expect(versions.filter((v) => v.isCurrent)).toHaveLength(1);
    expect(versions[0]!.uploadedBy).toBe("QA Library");
    const sorted = [...versions].sort((a, b) => b.versionNo - a.versionNo);
    expect(versions.map((v) => v.versionNo)).toEqual(sorted.map((v) => v.versionNo));

    const older = versions[1]!;
    const restore = await request(app).post(`${BASE}/items/guia-uso/versions/${older.versionId}/restore`).set("Authorization", manager.auth);
    expect(restore.status).toBe(200);
    expect(restore.body.item).toMatchObject({ id: "guia-uso", versionId: older.versionId, slides: older.slides });
  });

  it("@NEO-261 AC4 other roles get 403 on replace, history and restore, and 401 without a session", async () => {
    const admin = await staff("admin");
    const current = (await listItems(admin.auth)).find((i) => i.id === "guia-uso")!;
    for (const role of ["rep", "doctor", "kam", "msl"] as StaffRole[]) {
      const user = await staff(role);
      const put = await replace(user.auth, "guia-uso", { pdf: pdfBytes("nope"), slides: "2" });
      const hist = await request(app).get(`${BASE}/items/guia-uso/versions`).set("Authorization", user.auth);
      const restore = await request(app).post(`${BASE}/items/guia-uso/versions/${current.versionId}/restore`).set("Authorization", user.auth);
      expect([put.status, hist.status, restore.status]).toEqual([403, 403, 403]);
      expect((await listItems(user.auth)).find((i) => i.id === "guia-uso")!.versionId).toBe(current.versionId);
    }
    const anon = await replace("", "guia-uso", { pdf: pdfBytes("anon"), slides: "2" });
    expect(anon.status).toBe(401);
  });

  it("@NEO-261 AC5 refuses a non-PDF, an empty file and an oversized one, and keeps the current file", async () => {
    const manager = await staff("manager");
    const before = (await listItems(manager.auth)).find((i) => i.id === "guia-uso")!;

    const notPdf = await replace(manager.auth, "guia-uso", { pdf: Buffer.from("PK\u0003\u0004 not a pdf"), slides: "2" });
    const empty = await replace(manager.auth, "guia-uso", { pdf: Buffer.alloc(0), slides: "2" });
    const huge = await replace(manager.auth, "guia-uso", { pdf: Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(26 * 1024 * 1024)]), slides: "2" });
    const noFile = await replace(manager.auth, "guia-uso", { slides: "2" });
    const badSlides = await replace(manager.auth, "guia-uso", { pdf: pdfBytes("x"), slides: "0" });
    const badCover = await replace(manager.auth, "guia-uso", { pdf: pdfBytes("x"), cover: Buffer.from("not a jpeg"), slides: "2" });
    expect([notPdf.status, empty.status, huge.status, noFile.status, badSlides.status, badCover.status]).toEqual([400, 400, 400, 400, 400, 400]);

    const after = (await listItems(manager.auth)).find((i) => i.id === "guia-uso")!;
    expect(after.versionId).toBe(before.versionId);
  });

  it("@NEO-261 AC6 a rep opens the stored file through the signed URL; a bad or foreign token is refused", async () => {
    const manager = await staff("manager");
    const rep = await staff("rep");
    const body = pdfBytes("signed-file");
    await replace(manager.auth, "guia-uso", { pdf: body, cover: jpegBytes(), slides: "2" });
    const item = (await listItems(rep.auth)).find((i) => i.id === "guia-uso")!;

    const file = await request(app).get(item.file!.url);
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toContain("application/pdf");
    expect(Buffer.from(file.body).equals(body)).toBe(true);
    const cover = await request(app).get(item.cover!.url);
    expect(cover.status).toBe(200);
    expect(cover.headers["content-type"]).toContain("image/jpeg");

    const base = `${BASE}/files/${item.versionId}/file`;
    expect((await request(app).get(base)).status).toBe(404);
    expect((await request(app).get(`${base}?t=1.garbage`)).status).toBe(404);
    expect((await request(app).get(`${base}?t=${signLibraryFileToken(item.versionId, "cover")}`)).status).toBe(404);
    expect((await request(app).get(`${base}?t=${signLibraryFileToken(item.versionId, "file", Date.now() - 3600_000)}`)).status).toBe(404);

    const opened = await request(app).put("/api/v1/resources/documents/guia-uso/opened").set("Authorization", rep.auth);
    expect(opened.status).toBe(200);
    expect(opened.body).toMatchObject({ resourceId: "guia-uso", status: "completed" });
  });

  it("answers 404 for an unknown item or a version of another item", async () => {
    const manager = await staff("manager");
    const missing = await replace(manager.auth, "no-such-item", { pdf: pdfBytes("x"), slides: "2" });
    expect(missing.status).toBe(404);
    const protocol = (await listItems(manager.auth)).find((i) => i.id === "protocolo-atencion")!;
    const cross = await request(app).post(`${BASE}/items/guia-uso/versions/${protocol.versionId}/restore`).set("Authorization", manager.auth);
    expect(cross.status).toBe(404);
    const junk = await request(app).post(`${BASE}/items/guia-uso/versions/not-a-uuid/restore`).set("Authorization", manager.auth);
    expect(junk.status).toBe(404);
  });
});
