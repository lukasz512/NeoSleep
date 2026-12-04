import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcrypt";
import { withTenant } from "../src/db.js";
import { getDb } from "../src/db/connection.js";
import { assertTarget, seedQaAccounts, qaEmail, SUPABASE_REF } from "./seed-qa-users.js";

const SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
const STAFF = ["admin", "manager", "kam", "msl", "rep", "doctor", "support"] as const;

function tmpFile(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "qa-")), "qa-accounts.json");
}

async function roleRows(): Promise<Record<string, number>> {
  return withTenant(SLUG, async (c) => {
    const r = await c.query<{ role: string; n: string }>(
      `SELECT ur.role, count(*) n FROM users u JOIN identities i ON i.id = u.identity_id
         JOIN user_roles ur ON ur.user_id = u.id
        WHERE i.email LIKE 'qa+ns.%' AND u.deleted_at IS NULL GROUP BY 1`
    );
    return Object.fromEntries(r.rows.map((x) => [x.role, Number(x.n)]));
  });
}

describe("seed-qa-users", () => {
  it("@CORE-190 AC1 @CORE-190 AC2 @CORE-190 AC4 @CORE-190 AC5 creates every role with its links", async () => {
    const file = tmpFile();
    await seedQaAccounts("dev", file);
    const roles = await roleRows();
    for (const role of STAFF) expect(roles[role]).toBe(1);

    await withTenant(SLUG, async (c) => {
      const doc = await c.query(
        `SELECT 1 FROM practitioner pr JOIN identities i ON i.id = pr.identity_id
          WHERE i.email = $1 AND pr.status = 'active'`, [qaEmail("doctor")]);
      expect(doc.rows).toHaveLength(1);
      const pat = await c.query(
        `SELECT 1 FROM patient p JOIN identities i ON i.id = p.identity_id WHERE i.email = $1`, [qaEmail("patient")]);
      expect(pat.rows).toHaveLength(1);
      const hash = await c.query<{ password_hash: string }>(
        `SELECT u.password_hash FROM users u JOIN identities i ON i.id = u.identity_id WHERE i.email = $1`, [qaEmail("rep")]);
      const saved = JSON.parse(fs.readFileSync(file, "utf8")) as { accounts: Record<string, { password?: string }> };
      expect(await bcrypt.compare(saved.accounts.rep.password ?? "", hash.rows[0].password_hash)).toBe(true);
    });
    const board = await getDb().query(
      `SELECT is_active FROM platform.users WHERE lower(email) = lower($1) AND role = 'support'`, [qaEmail("support")]);
    expect(board.rows[0]?.is_active).toBe(true);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  }, 60_000);

  it("@CORE-190 AC3 re-running keeps counts and passwords, and heals a deactivated account", async () => {
    const file = tmpFile();
    await seedQaAccounts("dev", file);
    const first = fs.readFileSync(file, "utf8");
    await withTenant(SLUG, (c) =>
      c.query(`UPDATE users SET status = 'inactive' WHERE identity_id = (SELECT id FROM identities WHERE email = $1)`, [qaEmail("kam")]));
    await seedQaAccounts("dev", file);
    expect(fs.readFileSync(file, "utf8")).toBe(first);
    const roles = await roleRows();
    for (const role of STAFF) expect(roles[role]).toBe(1);
    const st = await withTenant(SLUG, (c) =>
      c.query<{ status: string }>(`SELECT u.status FROM users u JOIN identities i ON i.id = u.identity_id WHERE i.email = $1`, [qaEmail("kam")]));
    expect(st.rows[0].status).toBe("active");
  }, 60_000);

  it("@CORE-190 AC6 each target refuses the other environment's database", () => {
    const devUrl = `postgres://x@db.${SUPABASE_REF.dev}.supabase.co/postgres`;
    const prodUrl = `postgres://x@db.${SUPABASE_REF.prod}.supabase.co/postgres`;
    expect(() => assertTarget("dev", devUrl)).not.toThrow();
    expect(() => assertTarget("prod", prodUrl)).not.toThrow();
    expect(() => assertTarget("dev", prodUrl)).toThrow(/refusing/);
    expect(() => assertTarget("prod", devUrl)).toThrow(/refusing/);
    expect(() => assertTarget("dev", undefined)).toThrow(/refusing/);
  });
});
