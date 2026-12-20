import { describe, it, expect, vi, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";

// Storage is the only boundary faked here (Supabase Storage is an external service); the
// database, auth, scope checks and audit trail are real.
vi.mock("../services/partnerDocuments.js", () => ({
  createPartnerDocumentUploadUrl: vi.fn(async (path: string) => ({ path, signedUrl: `https://storage.test/upload/${path}` })),
  deletePartnerDocument: vi.fn(async () => undefined),
  statPartnerDocument: vi.fn(async () => ({ size: 5 })),
  getPartnerDocumentSignedUrl: vi.fn(async (path: string) => `https://storage.test/download/${path}`),
}));

import { app } from "../server.js";
import { withTenant, insertStaffUser, insertPatient, insertPractitioner, getFileAttachmentsForEntity } from "../db.js";
import { deletePartnerDocument, statPartnerDocument } from "../services/partnerDocuments.js";
import { RunDocumentInboxPurgeForTenant } from "../commands/documentInboxPurge.js";
import { signAuthToken } from "../utils/jwt.js";
import type { StaffRole } from "../db/users.js";

/**
 * CORE-484 document inbox through the real Express stack and real Postgres.
 * Story: docs/stories/core-484-global-search-file-inbox.md.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const TAG = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
/** Letters only: file-name matching ignores digits, so a unique surname must not contain any. */
const LETTERS = Array.from({ length: 10 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");

interface Account { id: string; auth: string; practitionerId?: string }

let accountSeq = 0;

async function account(role: StaffRole): Promise<Account> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-inbox-${role}-${accountSeq++}-${TAG}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    let practitionerId: string | undefined;
    if (role === "doctor") practitionerId = (await insertPractitioner(client, { first_name: "QA", last_name: `Doctor${LETTERS}`, email })).id;
    const user = await insertStaffUser(client, email, "QA", `Inbox ${role}`, role, hash, false);
    return { id: user!.id, practitionerId, auth: `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}` };
  });
}

const PDF = { mimeType: "application/pdf", sizeBytes: 120_000 };

async function register(who: Account, filename: string, extra: Record<string, unknown> = {}) {
  const res = await request(app).post("/api/v1/document-inbox").set("Authorization", who.auth).send({ filename, ...PDF, ...extra });
  expect(res.status).toBe(201);
  const id = res.body.id as string;
  const done = await request(app).post(`/api/v1/document-inbox/${id}/uploaded`).set("Authorization", who.auth);
  expect(done.status).toBe(204);
  return id;
}

const proposals = (who: Account, id: string) => request(app).get(`/api/v1/document-inbox/${id}/proposals`).set("Authorization", who.auth);

describe("document inbox", () => {
  let admin: Account;
  let doctor: Account;
  let otherDoctor: Account;
  let rep: Account;
  let anaId: string;
  let bethId: string;
  let doctorsPatientId: string;
  let foreignPatientId: string;

  beforeAll(async () => {
    admin = await account("admin");
    rep = await account("rep");
    doctor = await account("doctor");
    otherDoctor = await account("doctor");
    await withTenant(TENANT_SLUG, async (client) => {
      anaId = (await insertPatient(client, { first_name: "Ana", last_name: `Smith${LETTERS}` })).id;
      bethId = (await insertPatient(client, { first_name: "Beth", last_name: `Smith${LETTERS}` })).id;
      doctorsPatientId = (await insertPatient(client, { first_name: "Mine", last_name: `Own${LETTERS}` })).id;
      foreignPatientId = (await insertPatient(client, { first_name: "Theirs", last_name: `Foreign${LETTERS}` })).id;
      await client.query("UPDATE patient SET practitioner_id = $2 WHERE id = $1", [doctorsPatientId, doctor.practitionerId]);
      await client.query("UPDATE patient SET practitioner_id = $2 WHERE id = $1", [foreignPatientId, otherDoctor.practitionerId]);
    });
  });

  it("@CORE-484 AC3 attach: a file attached to a patient shows in their documents after a reload, audited without content", async () => {
    const id = await register(admin, `Ana_Smith${LETTERS}_results.pdf`);
    const p = await proposals(admin, id);
    expect(p.status).toBe(200);
    expect(p.body.leaderId).toBe(anaId);
    expect(p.body.candidates[0]).toMatchObject({ id: anaId, hits: 2 });

    const attach = await request(app).post(`/api/v1/document-inbox/${id}/attach`).set("Authorization", admin.auth).send({ patientId: anaId });
    expect(attach.status).toBe(200);

    const docs = await request(app).get(`/api/v1/patient/${anaId}/documents`).set("Authorization", admin.auth);
    expect(docs.status).toBe(200);
    expect(docs.body.map((d: { filename: string }) => d.filename)).toContain(`Ana_Smith${LETTERS}_results.pdf`);

    await withTenant(TENANT_SLUG, async (client) => {
      const rows = await getFileAttachmentsForEntity(client, "patient", anaId);
      expect(rows[0]?.metadata).toMatchObject({ source: "document_inbox", document_inbox_id: id });
      const audit = await client.query("SELECT metadata FROM audit_log WHERE entity_id = $1 AND metadata->>'event' = 'document_inbox_attach'", [anaId]);
      expect(audit.rowCount).toBe(1);
      expect(JSON.stringify(audit.rows[0].metadata)).not.toContain("Ana_Smith");
    });

    const again = await request(app).post(`/api/v1/document-inbox/${id}/attach`).set("Authorization", admin.auth).send({ patientId: anaId });
    expect(again.status).toBe(409);
  });

  it("@CORE-484 AC4 ambiguous: a surname shared by two patients returns candidates and no leader, and attaches nothing", async () => {
    const id = await register(admin, `Smith${LETTERS}.pdf`);
    const p = await proposals(admin, id);
    expect(p.status).toBe(200);
    expect(p.body.leaderId).toBeNull();
    expect(p.body.candidates.map((c: { id: string }) => c.id).sort()).toEqual([anaId, bethId].sort());

    await withTenant(TENANT_SLUG, async (client) => {
      const row = await client.query("SELECT status, patient_id FROM document_inbox WHERE id = $1", [id]);
      expect(row.rows[0]).toMatchObject({ status: "uploaded", patient_id: null });
    });
  });

  it("@CORE-484 AC5 no match: a file name that matches nobody offers a name to create a patient from", async () => {
    const id = await register(admin, `Zorro_Nobody${LETTERS}_2024.pdf`);
    const p = await proposals(admin, id);
    expect(p.status).toBe(200);
    expect(p.body.candidates).toEqual([]);
    expect(p.body.leaderId).toBeNull();
    expect(p.body.suggestedName).toBe(`Zorro Nobody${LETTERS}`);
  });

  it("@CORE-484 AC6 retention: an unapproved file is deleted from storage and the table after its 7 days", async () => {
    const id = await register(admin, `Expired${LETTERS}.pdf`);
    const waiting = await request(app).get("/api/v1/document-inbox").set("Authorization", admin.auth);
    const item = waiting.body.find((i: { id: string }) => i.id === id);
    expect(new Date(item.expiresAt).getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * 3600 * 1000);

    await withTenant(TENANT_SLUG, (client) => client.query("UPDATE document_inbox SET expires_at = now() - interval '1 minute' WHERE id = $1", [id]));
    const result = await RunDocumentInboxPurgeForTenant(TENANT_SLUG);
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(deletePartnerDocument).toHaveBeenCalledWith(expect.stringContaining(id));
    await withTenant(TENANT_SLUG, async (client) => {
      expect((await client.query("SELECT 1 FROM document_inbox WHERE id = $1", [id])).rowCount).toBe(0);
    });
  });

  it("@CORE-484 AC6 a storage failure keeps the row so the next purge retries, and a failed dismiss keeps it too", async () => {
    const id = await register(admin, `Retry${LETTERS}.pdf`);
    await withTenant(TENANT_SLUG, (client) => client.query("UPDATE document_inbox SET expires_at = now() - interval '1 minute' WHERE id = $1", [id]));
    vi.mocked(deletePartnerDocument).mockRejectedValueOnce(new Error("storage down"));
    const first = await RunDocumentInboxPurgeForTenant(TENANT_SLUG);
    expect(first.storageFailures).toBeGreaterThanOrEqual(1);
    await withTenant(TENANT_SLUG, async (client) => {
      expect((await client.query("SELECT 1 FROM document_inbox WHERE id = $1", [id])).rowCount).toBe(1);
    });
    await RunDocumentInboxPurgeForTenant(TENANT_SLUG);
    await withTenant(TENANT_SLUG, async (client) => {
      expect((await client.query("SELECT 1 FROM document_inbox WHERE id = $1", [id])).rowCount).toBe(0);
    });

    const other = await register(admin, `Keep${LETTERS}.pdf`);
    vi.mocked(deletePartnerDocument).mockRejectedValueOnce(new Error("storage down"));
    expect((await request(app).delete(`/api/v1/document-inbox/${other}`).set("Authorization", admin.auth)).status).toBeGreaterThanOrEqual(500);
    expect((await request(app).get(`/api/v1/document-inbox/${other}/proposals`).set("Authorization", admin.auth)).status).toBe(200);
  });

  it("@CORE-484 AC9 confirming an upload that never reached storage is refused, so nothing attachable exists", async () => {
    const res = await request(app).post("/api/v1/document-inbox").set("Authorization", admin.auth).send({ filename: `Ghost${LETTERS}.pdf`, ...PDF });
    vi.mocked(statPartnerDocument).mockResolvedValueOnce(null);
    const done = await request(app).post(`/api/v1/document-inbox/${res.body.id}/uploaded`).set("Authorization", admin.auth);
    expect(done.status).toBe(409);
    const attach = await request(app).post(`/api/v1/document-inbox/${res.body.id}/attach`).set("Authorization", admin.auth).send({ patientId: anaId });
    expect(attach.status).toBe(409);
  });

  it("@CORE-484 AC6 dismiss: dismissing a file deletes it and attaching it afterwards is a 404", async () => {
    const id = await register(admin, `Dismiss${LETTERS}.pdf`);
    expect((await request(app).delete(`/api/v1/document-inbox/${id}`).set("Authorization", admin.auth)).status).toBe(204);
    const attach = await request(app).post(`/api/v1/document-inbox/${id}/attach`).set("Authorization", admin.auth).send({ patientId: anaId });
    expect(attach.status).toBe(404);
  });

  it("@CORE-484 AC9 limits: other file types and oversize files are rejected and nothing is stored", async () => {
    const wrongType = await request(app).post("/api/v1/document-inbox").set("Authorization", admin.auth).send({ filename: "x.exe", mimeType: "application/x-msdownload", sizeBytes: 1000 });
    expect(wrongType.status).toBe(400);
    const tooBig = await request(app).post("/api/v1/document-inbox").set("Authorization", admin.auth).send({ filename: "big.pdf", mimeType: "application/pdf", sizeBytes: 11 * 1024 * 1024 });
    expect(tooBig.status).toBe(400);
    await withTenant(TENANT_SLUG, async (client) => {
      const r = await client.query("SELECT 1 FROM document_inbox WHERE filename IN ('x.exe','big.pdf')");
      expect(r.rowCount).toBe(0);
    });
  });

  it("@CORE-484 AC10 scope: a doctor cannot attach to another doctor's patient, a rep has no access, and files are private to their uploader", async () => {
    const id = await register(doctor, `Scoped${LETTERS}.pdf`);

    const foreign = await request(app).post(`/api/v1/document-inbox/${id}/attach`).set("Authorization", doctor.auth).send({ patientId: foreignPatientId });
    expect(foreign.status).toBe(404);

    const own = await request(app).get(`/api/v1/document-inbox/${id}/proposals`).set("Authorization", doctor.auth);
    expect(own.status).toBe(200);
    expect(own.body.candidates.map((c: { id: string }) => c.id)).not.toContain(foreignPatientId);

    const otherUser = await proposals(admin, id);
    expect(otherUser.status).toBe(404);

    const repTry = await request(app).post("/api/v1/document-inbox").set("Authorization", rep.auth).send({ filename: "a.pdf", ...PDF });
    expect(repTry.status).toBe(403);
    expect((await request(app).get("/api/v1/document-inbox")).status).toBe(401);

    const ok = await request(app).post(`/api/v1/document-inbox/${id}/attach`).set("Authorization", doctor.auth).send({ patientId: doctorsPatientId });
    expect(ok.status).toBe(200);
  });

  it("@CORE-512 AC3 manual search finds a patient by name, narrows by birth date and stays in the caller's scope", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      await client.query("UPDATE identities SET date_of_birth = '1971-03-04' WHERE id = (SELECT identity_id FROM patient WHERE id = $1)", [anaId]);
      await client.query("UPDATE identities SET date_of_birth = '1964-09-12' WHERE id = (SELECT identity_id FROM patient WHERE id = $1)", [bethId]);
    });
    const search = (who: Account, qs: string) => {
      const body = Object.fromEntries(new URLSearchParams(qs));
      return request(app).post("/api/v1/document-inbox/patient-search").set("Authorization", who.auth).send(body);
    };

    const both = await search(admin, `q=Smith${LETTERS}`);
    expect(both.status).toBe(200);
    expect(both.body.map((h: { id: string }) => h.id).sort()).toEqual([anaId, bethId].sort());
    expect(both.body.find((h: { id: string }) => h.id === anaId)).toMatchObject({ birthDate: "1971-03-04" });

    const narrowed = await search(admin, `q=Smith${LETTERS}&birthDate=1964-09-12`);
    expect(narrowed.body.map((h: { id: string }) => h.id)).toEqual([bethId]);

    expect((await search(admin, "q=a")).body).toEqual([]);

    expect((await search(doctor, `q=Foreign${LETTERS}`)).body).toEqual([]);
    expect((await search(doctor, `q=Own${LETTERS}`)).body.map((h: { id: string }) => h.id)).toEqual([doctorsPatientId]);

    expect((await search(rep, `q=Smith${LETTERS}`)).status).toBe(403);
    expect((await request(app).post("/api/v1/document-inbox/patient-search").send({ q: "Smith" })).status).toBe(401);
  });

  it("@CORE-546 AC1 the patient search takes a POST body only: a GET with the name in the URL finds nothing", async () => {
    const viaUrl = await request(app).get(`/api/v1/document-inbox/patient-search?q=Smith${LETTERS}`).set("Authorization", admin.auth);
    expect(viaUrl.status).toBe(404);
    const viaBody = await request(app).post("/api/v1/document-inbox/patient-search").set("Authorization", admin.auth).send({ q: `Smith${LETTERS}` });
    expect(viaBody.status).toBe(200);
    expect(viaBody.body.length).toBeGreaterThan(0);
    expect(viaBody.headers["cache-control"]).toBe("no-store");
  });

  it("@CORE-484 AC11 no external AI: proposals are built without any outgoing request", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    const id = await register(admin, `NoAi_Smith${LETTERS}.pdf`);
    const p = await proposals(admin, id);
    expect(p.status).toBe(200);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
