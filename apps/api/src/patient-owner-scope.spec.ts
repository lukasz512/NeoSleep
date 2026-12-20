import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import request from "supertest";
import { app } from "./server.js";
import { withTenant } from "./db.js";
import { insertPatient } from "./db/patient.js";
import { signPatientToken } from "./utils/jwt.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

interface Seeded {
  id: string;
  consentId: string;
  documentId: string;
  studyId: string;
}

async function seedPatient(): Promise<Seeded> {
  return withTenant(TENANT_SLUG, async (client) => {
    const p = await insertPatient(client, {
      first_name: "Pat",
      last_name: `Scope-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });
    const c = await client.query<{ id: string }>(
      `INSERT INTO consent (entity_type, entity_id, legal_basis, jurisdiction, purpose)
       VALUES ('patient', $1, 'consent', 'MX', 'care') RETURNING id`,
      [p.id],
    );
    const d = await client.query<{ id: string }>(
      `INSERT INTO file_attachment (entity_type, entity_id, url, filename, mime_type, size_bytes)
       VALUES ('patient', $1, 'https://example.test/f.pdf', 'f.pdf', 'application/pdf', 10) RETURNING id`,
      [p.id],
    );
    const s = await client.query<{ id: string }>(
      `INSERT INTO sleep_study (patient_id, study_date, status, study_type)
       VALUES ($1, CURRENT_DATE, 'study_complete', 'polysomnography') RETURNING id`,
      [p.id],
    );
    return { id: p.id, consentId: c.rows[0]!.id, documentId: d.rows[0]!.id, studyId: s.rows[0]!.id };
  });
}

function tokenFor(p: Seeded, tenant = TENANT_SLUG): string {
  return signPatientToken({ id: p.id, tenant, token_version: 0 });
}

function get(path: string, token: string) {
  return request(app).get(`/api/v1/patient-app/${path}`).set("Authorization", `Bearer ${token}`);
}

describe("patient owner scope (ADR-030)", () => {
  it("@NEO-294 AC1 another patient's consent, document or study id is 404", async () => {
    const a = await seedPatient();
    const b = await seedPatient();
    const t = tokenFor(a);
    expect((await get(`consents/${b.consentId}`, t)).status).toBe(404);
    expect((await get(`documents/${b.documentId}`, t)).status).toBe(404);
    expect((await get(`studies/${b.studyId}`, t)).status).toBe(404);
    expect((await get(`consents/${a.consentId}`, t)).status).toBe(200);
    expect((await get(`documents/${a.documentId}`, t)).status).toBe(200);
    expect((await get(`studies/${a.studyId}`, t)).status).toBe(200);
  });

  it("@NEO-294 AC2 lists return only the caller's rows", async () => {
    const a = await seedPatient();
    const b = await seedPatient();
    const t = tokenFor(a);
    const consents = await get("consents", t);
    const documents = await get("documents", t);
    const studies = await get("studies", t);
    expect(consents.body.map((r: { id: string }) => r.id)).toEqual([a.consentId]);
    expect(documents.body.map((r: { id: string }) => r.id)).toEqual([a.documentId]);
    expect(studies.body.map((r: { id: string }) => r.id)).toEqual([a.studyId]);
    expect(JSON.stringify([consents.body, documents.body, studies.body])).not.toContain(b.id);
  });

  it("@NEO-294 AC3 a token issued for another tenant is rejected", async () => {
    const a = await seedPatient();
    const res = await get("consents", tokenFor(a, "other_tenant"));
    expect(res.status).toBe(401);
  });

  it("@NEO-294 AC4 no patient route reads an owner id from req.params", () => {
    const dir = join(__dirname, "routes");
    const files = readdirSync(dir).filter((f) => /^patient[A-Za-z]*App\.ts$|^patientApp[A-Za-z]*\.ts$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(join(dir, f), "utf8");
      expect(src, f).not.toMatch(/req\.params\.(patient_?id|patientId|identity_?id|identityId|owner\w*)/i);
    }
  });
});
