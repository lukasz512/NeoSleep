import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "./server.js";
import { withTenant, insertStaffUser, getStaffUserByEmail, getUserById } from "./db.js";
import { signAuthToken } from "./utils/jwt.js";

// Single-tenant stage — tenant isolation is intentionally out of scope here.
// TODO(multi-tenant): once a second tenant schema is live, add a test proving
// a token issued under tenant A cannot read/act on tenant B's data.
//
// No audit_log assertions: insertAuditLog() (apps/api/src/db/audit-log.ts) is
// used exclusively for FHIR-entity mutations (lead/practitioner/encounter/...)
// in every route across this codebase — auth events (login/logout/password
// change) were never part of that convention, so there's nothing to assert.

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
const TEST_PASSWORD = "correct-horse-battery-staple";

let ipSeq = 0;
/** Gives each test its own X-Forwarded-For address so the shared, in-memory
 *  express-rate-limit buckets (keyed by req.ip; trust proxy is on — see
 *  server.ts) don't leak between unrelated tests in this file. */
function freshIp(): string {
  ipSeq += 1;
  return `10.${(ipSeq >> 16) & 255}.${(ipSeq >> 8) & 255}.${ipSeq & 255}`;
}

/** Unique per test run so re-running this file against a non-fresh local DB
 *  (container not recreated between runs) never collides with a previous
 *  run's row via insertStaffUser's ON CONFLICT (identity_id) DO NOTHING. */
function testEmail(label: string): string {
  return `qa-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;
}

async function createLoginUser(
  email: string,
  opts: { password?: string; forcePasswordChange?: boolean } = {},
): Promise<void> {
  const hash = await bcrypt.hash(opts.password ?? TEST_PASSWORD, 4);
  await withTenant(TENANT_SLUG, (client) =>
    insertStaffUser(client, email, "QA", "Pilot", "rep", hash, opts.forcePasswordChange ?? false),
  );
}

describe("Auth routes", () => {
  const email = testEmail("login");

  beforeAll(async () => {
    await createLoginUser(email);
  });

  describe("POST /api/v1/auth/login", () => {
    it("400s when email is missing", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ password: TEST_PASSWORD });
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("error");
      // NEO-109: names the field so the sign-in form can mark it.
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", field: "email", reason: "required" });
    });

    it("400s when password is missing", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email });
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("error");
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", field: "password", reason: "required" });
    });

    it("400s when password is under 8 characters, with the same generic message used for invalid credentials", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email, password: "short" });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Invalid email or password.");
      // A credentials verdict, not a field one — never says which part was wrong.
      expect(res.body).not.toHaveProperty("field");
    });

    it("401s for an unknown email with the generic message", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email: testEmail("nobody"), password: TEST_PASSWORD });
      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid email or password.");
    });

    it("401s for a wrong password with the identical generic message (no info leak vs. unknown email)", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email, password: "totally-wrong-password" });
      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid email or password.");
    });

    it("200s and returns an access token + refresh token + user on success", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email, password: TEST_PASSWORD });
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email, hasPassword: true });
      // CORE-45: the PWA keys per-user device settings (filters, offline cache) by tenant + user.
      expect(res.body.user.tenant).toBe(TENANT_SLUG);
      expect(typeof res.body.token).toBe("string");
      expect(res.body.token.split(".")).toHaveLength(3);
      // Opaque, not a JWT (ADR-020) — nothing to decode, just a random value.
      expect(typeof res.body.refresh_token).toBe("string");
      expect(res.body.refresh_token.length).toBeGreaterThanOrEqual(32);
      expect(res.body.refresh_token.split(".")).toHaveLength(1);
    });

    it("401s with the generic message for an inactive account even with the right password", async () => {
      const inactiveEmail = testEmail("inactive");
      await createLoginUser(inactiveEmail);
      await withTenant(TENANT_SLUG, (client) =>
        client.query(
          `UPDATE users SET status = 'inactive' WHERE identity_id = (SELECT id FROM identities WHERE email = $1)`,
          [inactiveEmail],
        ),
      );
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email: inactiveEmail, password: TEST_PASSWORD });
      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid email or password.");
    });

    it("eventually 429s after repeated attempts from the same client", async () => {
      const ip = freshIp();
      let sawTooMany = false;
      for (let i = 0; i < 15; i++) {
        const res = await request(app)
          .post("/api/v1/auth/login")
          .set("X-Forwarded-For", ip)
          .send({ email, password: "wrong-password-for-rate-limit-test" });
        if (res.status === 429) {
          sawTooMany = true;
          break;
        }
      }
      expect(sawTooMany).toBe(true);
    });
  });

  describe("GET /api/v1/auth/session", () => {
    it("401s without a token", async () => {
      const res = await request(app).get("/api/v1/auth/session").set("X-Forwarded-For", freshIp());
      expect(res.status).toBe(401);
      expect(res.body).toHaveProperty("error");
    });

    it("401s with a malformed Authorization header", async () => {
      const res = await request(app)
        .get("/api/v1/auth/session")
        .set("X-Forwarded-For", freshIp())
        .set("Authorization", "Bearer not-a-real-token");
      expect(res.status).toBe(401);
    });

    it("200s with the user shape when a valid bearer token is presented", async () => {
      const ip = freshIp();
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", ip)
        .send({ email, password: TEST_PASSWORD });
      expect(loginRes.status).toBe(200);

      const res = await request(app)
        .get("/api/v1/auth/session")
        .set("X-Forwarded-For", ip)
        .set("Authorization", `Bearer ${loginRes.body.token}`);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email, hasPassword: true });
    });

    // NEO-102: the account menu only offers "Change password" when this is true,
    // so a Google-only account (no password_hash) must read false.
    it("reports hasPassword=false for an account without a password (Google-only)", async () => {
      const googleEmail = testEmail("google-only");
      const user = await withTenant(TENANT_SLUG, async (client) => {
        await insertStaffUser(client, googleEmail, "QA", "Google", "rep", null, false);
        const row = await getStaffUserByEmail(client, googleEmail);
        return row ? await getUserById(client, row.id) : null;
      });
      expect(user?.has_password).toBe(false);
      const token = signAuthToken(user!);
      const res = await request(app)
        .get("/api/v1/auth/session")
        .set("X-Forwarded-For", freshIp())
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email: googleEmail, hasPassword: false });
    });
  });

  describe("POST /api/v1/auth/logout", () => {
    it("401s without a token, 204s with one, and revokes the presented refresh token (ADR-020)", async () => {
      const noTokenRes = await request(app).post("/api/v1/auth/logout").set("X-Forwarded-For", freshIp());
      expect(noTokenRes.status).toBe(401);

      const ip = freshIp();
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", ip)
        .send({ email, password: TEST_PASSWORD });

      const logoutRes = await request(app)
        .post("/api/v1/auth/logout")
        .set("X-Forwarded-For", ip)
        .set("Authorization", `Bearer ${loginRes.body.token}`)
        .send({ refresh_token: loginRes.body.refresh_token });
      expect(logoutRes.status).toBe(204);

      // The refresh token presented at logout must be dead afterward. Rotation,
      // reuse-detection, and multi-device independence are covered in auth-refresh.spec.ts.
      const refreshAfterLogout = await request(app)
        .post("/api/v1/auth/refresh")
        .set("X-Forwarded-For", ip)
        .send({ refresh_token: loginRes.body.refresh_token });
      expect(refreshAfterLogout.status).toBe(401);
    });
  });

  describe("POST /api/v1/auth/change-password", () => {
    it("401s without a token", async () => {
      const res = await request(app)
        .post("/api/v1/auth/change-password")
        .set("X-Forwarded-For", freshIp())
        .send({ current_password: TEST_PASSWORD, new_password: "a-new-long-password" });
      expect(res.status).toBe(401);
    });

    it("400s when the new password is under 8 characters", async () => {
      const changeEmail = testEmail("change-short");
      await createLoginUser(changeEmail);
      const ip = freshIp();
      const loginRes = await request(app).post("/api/v1/auth/login").set("X-Forwarded-For", ip).send({ email: changeEmail, password: TEST_PASSWORD });

      const res = await request(app)
        .post("/api/v1/auth/change-password")
        .set("X-Forwarded-For", ip)
        .set("Authorization", `Bearer ${loginRes.body.token}`)
        .send({ current_password: TEST_PASSWORD, new_password: "short" });
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", field: "new_password", reason: "invalid" });
    });

    it("401s when the current password is wrong", async () => {
      const changeEmail = testEmail("change-wrong-current");
      await createLoginUser(changeEmail);
      const ip = freshIp();
      const loginRes = await request(app).post("/api/v1/auth/login").set("X-Forwarded-For", ip).send({ email: changeEmail, password: TEST_PASSWORD });

      const res = await request(app)
        .post("/api/v1/auth/change-password")
        .set("X-Forwarded-For", ip)
        .set("Authorization", `Bearer ${loginRes.body.token}`)
        .send({ current_password: "not-the-current-password", new_password: "a-new-long-password" });
      expect(res.status).toBe(401);
    });

    it("200s on success, and invalidates every token issued before the change — including the one just used", async () => {
      const changeEmail = testEmail("change-success");
      // Not a forced change: a pending one answers 403 before the token version is read (CORE-574).
      await createLoginUser(changeEmail);
      const ip = freshIp();
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", ip)
        .send({ email: changeEmail, password: TEST_PASSWORD });
      const oldToken = loginRes.body.token as string;

      const res = await request(app)
        .post("/api/v1/auth/change-password")
        .set("X-Forwarded-For", ip)
        .set("Authorization", `Bearer ${oldToken}`)
        .send({ current_password: TEST_PASSWORD, new_password: "brand-new-password-please" });
      expect(res.status).toBe(200);

      // The pre-change token's signature/expiry are still valid, but its embedded
      // tokenVersion is now stale — buildContext (via any real, DB-touching route)
      // must reject it. /auth/session itself doesn't re-check (see auth.ts's
      // comment), so assert against a route that does go through buildContext.
      const staleRes = await request(app)
        .get("/api/v1/lead")
        .set("X-Forwarded-For", ip)
        .set("Authorization", `Bearer ${oldToken}`);
      expect(staleRes.status).toBe(401);

      const freshLoginRes = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email: changeEmail, password: "brand-new-password-please" });
      expect(freshLoginRes.status).toBe(200);
      const sessionRes = await request(app)
        .get("/api/v1/auth/session")
        .set("X-Forwarded-For", freshIp())
        .set("Authorization", `Bearer ${freshLoginRes.body.token}`);
      expect(sessionRes.body.user.forcePasswordChange).toBe(false);
    });
  });

  describe("POST /api/v1/auth/forgot-password", () => {
    it("400s without an email, naming the field (NEO-109)", async () => {
      const res = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("X-Forwarded-For", freshIp())
        .send({});
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ code: "VALIDATION_ERROR", field: "email", reason: "required" });
    });

    it("always 200s with the same generic message, whether or not the email exists", async () => {
      const existingRes = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("X-Forwarded-For", freshIp())
        .send({ email });
      const missingRes = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("X-Forwarded-For", freshIp())
        .send({ email: testEmail("never-registered") });

      expect(existingRes.status).toBe(200);
      expect(missingRes.status).toBe(200);
      expect(existingRes.body.message).toBe(missingRes.body.message);
      // NOTE: outside production, the existing-account branch also returns a
      // devResetLink field (see auth.ts) that the missing-account branch never
      // has — a dev/test convenience for driving the reset flow below without
      // real email delivery. The anti-enumeration guarantee is therefore only
      // fully closed in production (NODE_ENV=production strips devResetLink);
      // here we only assert the two `message` texts are identical.
    });
  });

  describe("GET /api/v1/auth/reset-password/validate and POST /api/v1/auth/reset-password", () => {
    it("reports a freshly issued token as valid and a made-up token as invalid", async () => {
      const forgotRes = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("X-Forwarded-For", freshIp())
        .send({ email });
      const token = new URL(forgotRes.body.devResetLink).searchParams.get("token")!;

      const validRes = await request(app)
        .get(`/api/v1/auth/reset-password/validate?token=${encodeURIComponent(token)}`)
        .set("X-Forwarded-For", freshIp());
      expect(validRes.body).toEqual({ valid: true });

      const invalidRes = await request(app)
        .get("/api/v1/auth/reset-password/validate?token=not-a-real-token")
        .set("X-Forwarded-For", freshIp());
      expect(invalidRes.body).toEqual({ valid: false });
    });

    it("resets the password with a valid token, is single-use, and 400s a too-short new password", async () => {
      const resetEmail = testEmail("reset-flow");
      await createLoginUser(resetEmail);

      const forgotRes = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("X-Forwarded-For", freshIp())
        .send({ email: resetEmail });
      const token = new URL(forgotRes.body.devResetLink).searchParams.get("token")!;

      const shortRes = await request(app)
        .post("/api/v1/auth/reset-password")
        .set("X-Forwarded-For", freshIp())
        .send({ token, new_password: "short" });
      expect(shortRes.status).toBe(400);
      expect(shortRes.body).toMatchObject({ code: "VALIDATION_ERROR", field: "new_password", reason: "invalid" });

      const resetRes = await request(app)
        .post("/api/v1/auth/reset-password")
        .set("X-Forwarded-For", freshIp())
        .send({ token, new_password: "brand-new-reset-password" });
      expect(resetRes.status).toBe(200);

      const replayRes = await request(app)
        .post("/api/v1/auth/reset-password")
        .set("X-Forwarded-For", freshIp())
        .send({ token, new_password: "yet-another-password-1" });
      expect(replayRes.status).toBe(400);

      const loginNew = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email: resetEmail, password: "brand-new-reset-password" });
      expect(loginNew.status).toBe(200);

      const loginOld = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email: resetEmail, password: TEST_PASSWORD });
      expect(loginOld.status).toBe(401);
    });

    it("400s a reset attempt with an invalid/expired token", async () => {
      const res = await request(app)
        .post("/api/v1/auth/reset-password")
        .set("X-Forwarded-For", freshIp())
        .send({ token: "not-a-real-token", new_password: "irrelevant-but-long-enough" });
      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/auth/session", () => {
    it("returns the tenant with the user, so the PWA can scope per-user device settings (CORE-45)", async () => {
      const login = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", freshIp())
        .send({ email, password: TEST_PASSWORD });
      const res = await request(app)
        .get("/api/v1/auth/session")
        .set("Authorization", `Bearer ${login.body.token}`);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email, tenant: TENANT_SLUG });
    });
  });
});
