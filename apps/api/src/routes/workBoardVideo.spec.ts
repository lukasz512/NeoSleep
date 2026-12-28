import { describe, it, expect, afterAll, beforeAll, beforeEach, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";
import { RunWorkMediaPurge } from "../commands/workMediaPurge.js";

// Storage is the only stub: the bucket is not configured in tests. Postgres stays real.
const storage = vi.hoisted(() => ({
  uploadPartnerDocument: vi.fn(async () => undefined),
  deletePartnerDocument: vi.fn(async () => undefined),
  getPartnerDocumentSignedUrl: vi.fn(async (path: string) => `https://storage.test/signed/${path}`),
  downloadPartnerDocument: vi.fn(),
  createPartnerDocumentUploadUrl: vi.fn(async (path: string) => ({ path, signedUrl: `https://storage.test/upload/${path}` })),
  statPartnerDocument: vi.fn(async () => ({ size: 5_000_000 })),
}));
vi.mock("../services/partnerDocuments.js", () => storage);

/** Recordings on work items (CORE-590): signed upload, record, frames, retention. Real Express + Postgres. */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEAM = `V${Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;
const BASE = "/api/v1/platform/work";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const DAY = 24 * 60 * 60 * 1000;

describe("work board recordings", () => {
  let auth: string;
  let email: string;

  async function newItem(title: string): Promise<{ key: string; id: string }> {
    const res = await request(app).post(`${BASE}/items`).set("Authorization", auth).send({ team: TEAM, title });
    return { key: res.body.item.key as string, id: res.body.item.id as string };
  }
  async function uploadVideo(key: string): Promise<{ id: string; path: string }> {
    const meta = { filename: "Screen Recording.mov", mime_type: "video/quicktime", size_bytes: 5_000_000 };
    const issued = await request(app).post(`${BASE}/items/${key}/attachments/video-upload`).set("Authorization", auth).send(meta);
    expect(issued.status).toBe(201);
    const rec = await request(app).post(`${BASE}/items/${key}/attachments/video`).set("Authorization", auth).send({ ...meta, path: issued.body.path });
    expect(rec.status).toBe(201);
    return { id: rec.body.attachment.id as string, path: issued.body.path as string };
  }
  async function list(key: string): Promise<{ id: string; kind: string; parent_id: string | null }[]> {
    return (await request(app).get(`${BASE}/items/${key}`).set("Authorization", auth)).body.attachments;
  }
  async function closeAt(id: string, daysAgo: number): Promise<void> {
    await getDb().query(
      `UPDATE platform.work_item SET status = 'done', completed_at = now() - make_interval(days => $2), status_changed_at = now() - make_interval(days => $2) WHERE id = $1`,
      [id, daysAgo],
    );
  }

  beforeAll(async () => {
    email = `qa-wbv-${SUFFIX}@neosleepcare.com`;
    await withTenant(TENANT_SLUG, async (client) => {
      const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
      const user = await insertStaffUser(client, email, "QA", "Video", "admin", hash, false);
      auth = `Bearer ${signAuthToken({ id: user!.id, email, role: "admin", token_version: 0 })}`;
    });
    await getDb().query(`INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Video', 'owner', true)`, [email]);
    await getDb().query(`INSERT INTO platform.work_team (key, name, kind, sort_order) VALUES ($1, 'QA video', 'client', 997)`, [TEAM]);
  });
  beforeEach(() => vi.clearAllMocks());
  afterAll(async () => {
    await getDb().query("DELETE FROM platform.work_item WHERE team_key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_team WHERE key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.users WHERE lower(email) = $1", [email]);
  });

  it("@CORE-590 AC1 issues a signed upload URL for a video up to 100 MB and refuses the rest first", async () => {
    const { key } = await newItem("limits");
    const url = `${BASE}/items/${key}/attachments/video-upload`;
    const ok = await request(app).post(url).set("Authorization", auth).send({ filename: "a.mp4", mime_type: "video/mp4", size_bytes: 100 * 1024 * 1024 });
    expect(ok.status).toBe(201);
    expect(ok.body.upload_url).toMatch(/^https:\/\/storage\.test\/upload\/work-board\//);
    storage.createPartnerDocumentUploadUrl.mockClear();
    const big = await request(app).post(url).set("Authorization", auth).send({ filename: "a.mp4", mime_type: "video/mp4", size_bytes: 100 * 1024 * 1024 + 1 });
    const pdf = await request(app).post(url).set("Authorization", auth).send({ filename: "a.pdf", mime_type: "application/pdf", size_bytes: 10 });
    expect([big.status, pdf.status]).toEqual([400, 400]);
    expect(storage.createPartnerDocumentUploadUrl).not.toHaveBeenCalled();
  });

  it("@CORE-590 AC2 records an uploaded recording, and refuses a path this ticket did not issue", async () => {
    const { key } = await newItem("record");
    const video = await uploadVideo(key);
    const found = (await list(key)).find((a) => a.id === video.id);
    expect(found).toMatchObject({ kind: "video" });
    const meta = { filename: "x.mov", mime_type: "video/quicktime", size_bytes: 1000 };
    const other = await request(app).post(`${BASE}/items/${key}/attachments/video`).set("Authorization", auth).send({ ...meta, path: "work-board/other/x.mov" });
    expect(other.status).toBe(400);
    // A recorded object cannot be registered again (as a video it would be purged with the ticket).
    const again = await request(app).post(`${BASE}/items/${key}/attachments/video`).set("Authorization", auth).send({ ...meta, path: video.path });
    expect(again.status).toBe(400);
    expect(JSON.stringify(again.body)).toContain("already recorded");
    storage.statPartnerDocument.mockResolvedValueOnce(null as never);
    const fresh = `work-board/${(await request(app).get(`${BASE}/items/${key}`).set("Authorization", auth)).body.item.id}/never-uploaded.mov`;
    const missing = await request(app).post(`${BASE}/items/${key}/attachments/video`).set("Authorization", auth).send({ ...meta, path: fresh });
    expect(missing.status).toBe(400);
  });

  it("@CORE-590 AC3 attaches a still as a frame of the recording", async () => {
    const { key } = await newItem("frames");
    const video = await uploadVideo(key);
    const frame = await request(app).post(`${BASE}/items/${key}/attachments`).set("Authorization", auth).field("parent", video.id).attach("file", PNG, { filename: "frame-1.png", contentType: "image/png" });
    expect(frame.status).toBe(201);
    expect(frame.body.attachment).toMatchObject({ kind: "frame", parent_id: video.id });
    const bad = await request(app).post(`${BASE}/items/${key}/attachments`).set("Authorization", auth).field("parent", "00000000-0000-4000-8000-000000000000").attach("file", PNG, { filename: "f.png", contentType: "image/png" });
    expect(bad.status).toBe(400);
  });

  it("@CORE-584 AC2 @CORE-590 AC4 deletes the video when the ticket closes and its frames 30 days later; open tickets keep everything", async () => {
    const open = await newItem("still open");
    const openVideo = await uploadVideo(open.key);
    const closed = await newItem("closed");
    const video = await uploadVideo(closed.key);
    await request(app).post(`${BASE}/items/${closed.key}/attachments`).set("Authorization", auth).field("parent", video.id).attach("file", PNG, { filename: "f.png", contentType: "image/png" });

    await closeAt(closed.id, 1);
    storage.deletePartnerDocument.mockClear();
    const first = await RunWorkMediaPurge();
    expect(first.videos).toBeGreaterThanOrEqual(1);
    expect(storage.deletePartnerDocument).toHaveBeenCalledWith(video.path);
    expect((await list(closed.key)).map((a) => a.kind)).toEqual(["frame"]);
    expect((await list(open.key)).map((a) => a.id)).toContain(openVideo.id);

    await closeAt(closed.id, 31);
    const second = await RunWorkMediaPurge();
    expect(second.frames).toBeGreaterThanOrEqual(1);
    expect(await list(closed.key)).toEqual([]);
    expect((await list(open.key)).map((a) => a.id)).toContain(openVideo.id);
  });

  it("@CORE-590 AC4 keeps the row when the stored object cannot be deleted, so the next run retries", async () => {
    const { key, id } = await newItem("storage down");
    await uploadVideo(key);
    await closeAt(id, 1);
    storage.deletePartnerDocument.mockRejectedValueOnce(new Error("storage down"));
    const failed = await RunWorkMediaPurge();
    expect(failed.storageFailures).toBeGreaterThanOrEqual(1);
    expect((await list(key)).map((a) => a.kind)).toEqual(["video"]);
    await RunWorkMediaPurge();
    expect(await list(key)).toEqual([]);
  });
});
