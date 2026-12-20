import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { app } from "./server.js";
import { withTenant, insertPatient } from "./db.js";
import { verifyPatientToken } from "./utils/jwt.js";
import { hashToken } from "./utils/hashToken.js";
import { generateToken } from "./utils/generateToken.js";

/** NEO-335 — real Postgres; only the Resend boundary is mocked (same pattern as patient-invite.spec.ts). */
const { sendMock } = vi.hoisted(() => ({
  sendMock: vi.fn(async (..._args: unknown[]): Promise<string | null> => "re_test_code"),
}));
vi.mock("./mailer.js", async (importActual) => ({
  ...(await importActual<typeof import("./mailer.js")>()),
  sendPatientLoginCodeEmail: sendMock,
}));

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const suffix = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function newPatient(): Promise<{ id: string; email: string }> {
  const email = `login.${suffix()}@example.mx`;
  const patient = await withTenant(TENANT_SLUG, (client) => insertPatient(client, { first_name: "Ana", last_name: `Login-${suffix()}`, email, region: "MX" }));
  return { id: patient.id, email };
}

// Each test is its own caller, so the real per-IP limiters stay on without one test starving the next.
let ip = "10.0.0.1";
const post = (path: string) => request(app).post(`/api/v1/public/${path}`).set("X-Forwarded-For", ip);
const askCode = (email: string) => post("patient-auth/code").send({ email });
const verify = (email: string, code: string) => post("patient-auth/verify").send({ email, code });
const refresh = (refresh_token: string) => post("patient-auth/refresh").send({ refresh_token });
const sentCode = () => String(sendMock.mock.calls.at(-1)![1]);

beforeEach(() => {
  ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  sendMock.mockReset();
  sendMock.mockResolvedValue(`re_${suffix()}`);
});

describe("patient email-code sign-in (ADR-031)", () => {
  it("@NEO-335 AC1 a known and an unknown email get the same answer; only the known one gets a 6-digit code", async () => {
    const { email } = await newPatient();
    const known = await askCode(email);
    const unknown = await askCode(`nobody.${suffix()}@example.mx`);
    expect(known.status).toBe(204);
    expect(unknown.status).toBe(204);
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sentCode()).toMatch(/^\d{6}$/);
  });

  it("@NEO-335 AC2 the right code signs in; a wrong, an old and a used code are refused the same way", async () => {
    const { id, email } = await newPatient();
    await askCode(email);
    const first = sentCode();
    await askCode(email);
    const second = sentCode();
    const wrong = await verify(email, second === "000000" ? "000001" : "000000");
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe("CODE_INVALID");
    if (first !== second) expect((await verify(email, first)).body.code).toBe("CODE_INVALID");
    const ok = await verify(email, second);
    expect(ok.status).toBe(200);
    expect(verifyPatientToken(ok.body.token as string).sub).toBe(id);
    expect(ok.body.refresh_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const again = await verify(email, second);
    expect(again.status).toBe(401);
    expect(again.body.code).toBe("CODE_INVALID");
  });

  it("@NEO-335 AC3 five wrong tries kill the code, even the correct one", async () => {
    const { email } = await newPatient();
    await askCode(email);
    const code = sentCode();
    const bad = code === "123456" ? "654321" : "123456";
    for (let i = 0; i < 5; i++) expect((await verify(email, bad)).status).toBe(401);
    const late = await verify(email, code);
    expect(late.status).toBe(401);
    expect(late.body.code).toBe("CODE_INVALID");
  });

  it("@NEO-335 AC4 the refresh token renews the session and rotates; reusing the old one ends all sessions", async () => {
    const { email } = await newPatient();
    await askCode(email);
    const session = (await verify(email, sentCode())).body as { token: string; refresh_token: string };
    const renewed = await refresh(session.refresh_token);
    expect(renewed.status).toBe(200);
    expect(renewed.body.refresh_token).not.toBe(session.refresh_token);
    const reuse = await refresh(session.refresh_token);
    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe("SESSION_ENDED");
    const afterTheft = await refresh(renewed.body.refresh_token as string);
    expect(afterTheft.status).toBe(401);
  });

  it("@NEO-335 AC5 logout revokes the refresh token; a token_version bump kills the access token on the next call", async () => {
    const { id, email } = await newPatient();
    await askCode(email);
    const session = (await verify(email, sentCode())).body as { token: string; refresh_token: string };
    expect((await post("patient-auth/logout").send({ refresh_token: session.refresh_token })).status).toBe(204);
    expect((await refresh(session.refresh_token)).status).toBe(401);

    await askCode(email);
    const second = (await verify(email, sentCode())).body as { token: string };
    const me = () => request(app).get("/api/v1/patient-app/me").set("Authorization", `Bearer ${second.token}`);
    expect((await me()).status).toBe(200);
    await withTenant(TENANT_SLUG, (client) => client.query(`UPDATE patient SET token_version = token_version + 1 WHERE id = $1`, [id]));
    expect((await me()).status).toBe(401);
  });

  it("@NEO-335 AC6 the invite link also gives a refresh token", async () => {
    const { id } = await newPatient();
    const token = generateToken();
    await withTenant(TENANT_SLUG, (client) =>
      client.query(`INSERT INTO patient_invite (patient_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [id, hashToken(token)])
    );
    const res = await post("patient-invite/redeem").send({ token });
    expect(res.status).toBe(200);
    expect((await refresh(res.body.refresh_token as string)).status).toBe(200);
  });

  it("@NEO-335 AC7 a second patient never sees the first patient's data", async () => {
    const a = await newPatient();
    const b = await newPatient();
    const sessionOf = async (email: string) => {
      await askCode(email);
      return (await verify(email, sentCode())).body.token as string;
    };
    const tokenA = await sessionOf(a.email);
    const tokenB = await sessionOf(b.email);
    const get = (path: string, token: string) => request(app).get(`/api/v1/patient-app/${path}`).set("Authorization", `Bearer ${token}`);
    expect((await get("me", tokenA)).body.id).toBe(a.id);
    expect((await get("me", tokenB)).body.id).toBe(b.id);
    const consentId = await withTenant(TENANT_SLUG, async (client) => {
      const r = await client.query<{ id: string }>(
        `INSERT INTO consent (entity_type, entity_id, legal_basis, jurisdiction, purpose) VALUES ('patient', $1, 'consent', 'MX', 'care') RETURNING id`,
        [a.id]
      );
      return r.rows[0]!.id;
    });
    expect((await get("consents", tokenA)).body).toHaveLength(1);
    expect((await get(`consents/${consentId}`, tokenA)).status).toBe(200);
    expect((await get(`consents/${consentId}`, tokenB)).status).toBe(404);
    for (const list of ["consents", "documents", "studies"]) expect((await get(list, tokenB)).body).toEqual([]);
  });
});
