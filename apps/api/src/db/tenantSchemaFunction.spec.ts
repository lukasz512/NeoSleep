import { describe, it, expect, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { getDb } from "./connection.js";

const SCHEMA = `tenant_core346_${Date.now()}`;

afterAll(async () => {
  await getDb().query(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
});

describe("create_tenant_schema()", () => {
  it("@CORE-346 AC1 provisions email_click and the widened email_send", async () => {
    await getDb().query("SELECT create_tenant_schema($1)", [SCHEMA]);

    const tables = await getDb().query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = $1`,
      [SCHEMA]
    );
    expect(tables.rows.map((r) => r.table_name)).toEqual(expect.arrayContaining(["email_send", "email_click"]));

    const cols = await getDb().query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'email_send'`,
      [SCHEMA]
    );
    expect(cols.rows.map((r) => r.column_name)).toContain("document_link_id");

    const check = await getDb().query<{ def: string }>(
      `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = $1 AND t.relname = 'email_send' AND c.conname = 'email_send_status_check'`,
      [SCHEMA]
    );
    expect(check.rows[0]?.def).toContain("opened");
    expect(check.rows[0]?.def).toContain("clicked");
  });

  it("@CORE-346 AC2 matches the reference tenant schema (parity check)", () => {
    const out = execFileSync("pnpm", ["exec", "tsx", "scripts/check-tenant-schema-parity.ts"], {
      encoding: "utf-8",
      env: process.env,
    });
    expect(out).toContain("matches the reference schema");
  });
});
