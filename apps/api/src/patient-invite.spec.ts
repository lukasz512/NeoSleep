import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcrypt";
import request from "supertest";
import { app } from "./server.js";
import { withTenant, insertStaffUser, insertPatient, getGlobalTerritoryId } from "./db.js";
import type { TenantContext } from "./context/TenantContext.js";
import { verifyPatientToken } from "./utils/jwt.js";
import { hashToken } from "./utils/hashToken.js";
import {
  SendPatientInviteCommand,
  GetPatientInviteStatusQuery,
  PatientHasNoEmailForInviteError,
} from "./commands/patientInvite.js";

/** NEO-295 — real Postgres; only the Resend boundary is mocked (same pattern as questionnaireEmail.spec.ts). */
const { sendMock } = vi.hoisted(() => ({
  sendMock: vi.fn(async (..._args: unknown[]): Promise<string | null> => "re_test_invite"),
}));
vi.mock("./mailer.js", async (importActual) => ({
  ...(await importActual<typeof import("./mailer.js")>()),
  sendPatientInviteEmail: sendMock,
}));

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const ORIGIN = "https://pwa-dev.example.test";
type Client = TenantContext["client"];

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function buildContext(client: Client): Promise<TenantContext> {
  const email = `qa-patient-invite-${uniqueSuffix()}@neosleepcare.com`;
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const territory = await getGlobalTerritoryId(client);
  const user = await insertStaffUser(client, email, "QA", "Doctor", "admin", hash, false, null, null, territory);
  return { slug: TENANT_SLUG, client, user: { id: user!.id, email, role: "admin", roles: [{ role: "admin", territory_id: territory }] }, requestId: `test-${uniqueSuffix()}` };
}

/** Sends one invite and returns the raw token the patient's mail would carry (the fragment of the link). */
async function sendInvite(): Promise<{ patientId: string; token: string }> {
  const patientId = await withTenant(TENANT_SLUG, async (client) => {
    const ctx = await buildContext(client);
    const patient = await insertPatient(client, { first_name: "Ana", last_name: `Invite-${uniqueSuffix()}`, email: `ana.${uniqueSuffix()}@example.mx`, region: "MX" });
    await SendPatientInviteCommand(ctx, patient.id, ORIGIN);
    return patient.id;
  });
  const link = String(sendMock.mock.calls.at(-1)![1]);
  return { patientId, token: link.split("#")[1]! };
}

function redeem(token: string) {
  return request(app).post("/api/v1/public/patient-invite/redeem").send({ token });
}

beforeEach(() => {
  sendMock.mockReset();
  sendMock.mockResolvedValue(`re_${uniqueSuffix()}`);
});

describe("patient invite (ADR-030 rule 3)", () => {
  it("@NEO-295 AC1 a valid invite signs the patient in once; the second use is 410 LINK_INVALID", async () => {
    const { patientId, token } = await sendInvite();
    const first = await redeem(token);
    expect(first.status).toBe(200);
    const claims = verifyPatientToken(first.body.token as string);
    expect(claims.sub).toBe(patientId);
    const second = await redeem(token);
    expect(second.status).toBe(410);
    expect(second.body.code).toBe("LINK_INVALID");
  });

  it("@NEO-295 AC2 an unknown, malformed or expired token returns the identical 410 body", async () => {
    const { patientId, token } = await sendInvite();
    await withTenant(TENANT_SLUG, (c) => c.query(`UPDATE patient_invite SET expires_at = now() - interval '1 minute' WHERE patient_id = $1`, [patientId]));
    const expired = await redeem(token);
    const unknown = await redeem("A".repeat(43));
    const malformed = await redeem("nope");
    for (const r of [expired, unknown, malformed]) expect(r.status).toBe(410);
    expect(unknown.body).toEqual(expired.body);
    expect(malformed.body).toEqual(expired.body);
  });

  it("@NEO-295 AC3 only the SHA-256 hash of the token is stored", async () => {
    const { patientId, token } = await sendInvite();
    const rows = await withTenant(TENANT_SLUG, async (c) => (await c.query<Record<string, unknown>>(`SELECT * FROM patient_invite WHERE patient_id = $1`, [patientId])).rows);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).toBe(hashToken(token));
    expect(JSON.stringify(rows[0])).not.toContain(token);
  });

  it("@NEO-295 AC4 the clinic sees the invite status (none, sent, used) and a patient without email is refused", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const ctx = await buildContext(client);
      const patient = await insertPatient(client, { first_name: "Eva", last_name: `Status-${uniqueSuffix()}`, email: `eva.${uniqueSuffix()}@example.mx`, region: "MX" });
      expect((await GetPatientInviteStatusQuery(ctx, patient.id)).status).toBe("none");
      await SendPatientInviteCommand(ctx, patient.id, ORIGIN);
      const sent = await GetPatientInviteStatusQuery(ctx, patient.id);
      expect(sent.status).toBe("sent");
      expect(sent.sent_to).toMatch(/^e\*\*\*@example\.mx$/);
      await client.query(`UPDATE patient_invite SET used_at = now() WHERE patient_id = $1`, [patient.id]);
      expect((await GetPatientInviteStatusQuery(ctx, patient.id)).status).toBe("used");

      const noEmail = await insertPatient(client, { first_name: "Sin", last_name: `Correo-${uniqueSuffix()}`, region: "MX" });
      await expect(SendPatientInviteCommand(ctx, noEmail.id, ORIGIN)).rejects.toBeInstanceOf(PatientHasNoEmailForInviteError);
    });
  });
});
