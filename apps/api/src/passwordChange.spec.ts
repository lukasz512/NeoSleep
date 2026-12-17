import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "./server.js";
import { withTenant, insertStaffUser } from "./db.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
const TEMP = "temporary-password-1";
const OWN = "my-own-password-2";

let ip = 0;
const freshIp = () => `10.74.0.${(ip += 1)}`;
const email = (label: string) => `qa-574-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;

async function createUser(address: string, password: string | null, mustChange: boolean): Promise<void> {
  const hash = password ? await bcrypt.hash(password, 4) : null;
  await withTenant(TENANT_SLUG, (client) => insertStaffUser(client, address, "QA", "Pilot", "admin", hash, mustChange));
}

const post = (path: string, body: object, token?: string) => {
  const req = request(app).post(`/api/v1${path}`).set("X-Forwarded-For", freshIp());
  if (token) req.set("Authorization", `Bearer ${token}`);
  return req.send(body);
};
const get = (path: string, token: string) =>
  request(app).get(`/api/v1${path}`).set("X-Forwarded-For", freshIp()).set("Authorization", `Bearer ${token}`);

describe("password change is mandatory and there is no default password", () => {
  it("@CORE-574 AC1 an account without a password gets one only through the emailed link", async () => {
    const address = email("seeded");
    await createUser(address, null, true);

    const guess = await post("/auth/login", { email: address, password: "ChangeMe1!" });
    expect(guess.status).toBe(401);

    const forgot = await post("/auth/forgot-password", { email: address });
    const token = new URL(forgot.body.devResetLink as string).searchParams.get("token");
    expect((await post("/auth/reset-password", { token, new_password: OWN })).status).toBe(200);

    const login = await post("/auth/login", { email: address, password: OWN });
    expect(login.status).toBe(200);
    expect(login.body.forcePasswordChange).toBe(false);
  });

  it("@CORE-574 AC2 a pending password change closes data routes, also after a token refresh", async () => {
    const address = email("pending");
    await createUser(address, TEMP, true);
    const login = await post("/auth/login", { email: address, password: TEMP });
    const refreshed = await post("/auth/refresh", { refresh_token: login.body.refresh_token });

    for (const token of [login.body.token as string, refreshed.body.token as string]) {
      for (const path of ["/lead", "/patient", "/practitioner"]) {
        const res = await get(path, token);
        expect(res.status).toBe(403);
        expect(res.body.reason).toBe("PASSWORD_CHANGE_REQUIRED");
      }
      const session = await get("/auth/session", token);
      expect(session.body.user.forcePasswordChange).toBe(true);
    }
  });

  it("@CORE-574 AC3 after changing the password the user works normally", async () => {
    const address = email("changed");
    await createUser(address, TEMP, true);
    const first = await post("/auth/login", { email: address, password: TEMP });
    const change = await post("/auth/change-password", { current_password: TEMP, new_password: OWN }, first.body.token);
    expect(change.status).toBe(200);

    const login = await post("/auth/login", { email: address, password: OWN });
    expect(login.body.forcePasswordChange).toBe(false);
    expect((await get("/lead", login.body.token)).status).toBe(200);
  });
});
