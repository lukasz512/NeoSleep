/**
 * CORE-190: one QA account per role, on dev and on prod. Idempotent, no manual SQL.
 *
 *   pnpm exec tsx --env-file=<env> scripts/seed-qa-users.ts --target dev|prod [--out <abs path>]
 *   (dev env = the main repo .env; prod env = .claude/local/supabase-dev.env)
 *
 * Roles: admin, manager, kam, msl, rep, doctor, support (logins) and patient
 * (a record only: patient login is not built yet, see CLAUDE.md "Identity types").
 *
 * - The target is checked against the Supabase project ref in DATABASE_URL, so the
 *   dev script can never write to prod or the other way round.
 * - Passwords are read from, and written to, .claude/local/qa-accounts.json only
 *   (gitignored). An existing password is kept; a missing one is generated.
 *   The DB stores the bcrypt hash only. Re-running re-applies the hash, the role,
 *   the scope and the active status, so a drifted account heals.
 * - support also gets a platform.users row (role 'support'): that is the board access.
 * - Not touched: qa-smoke@ (seed-qa-user.ts, the post-merge smoke account).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import type { Pool, PoolClient } from "pg";
import { withTenant, insertStaffUser } from "../src/db.js";
import { insertPractitioner } from "../src/db/practitioner.js";
import { insertPatient } from "../src/db/patient.js";
import { getCountryTerritoryId } from "../src/db/territory.js";
import { getDb } from "../src/db/connection.js";
import type { StaffRole } from "../src/db/users.js";

export type QaTarget = "dev" | "prod";
export const SUPABASE_REF: Record<QaTarget, string> = {
  dev: "ladrzxlypdlkqtzcnucp",
  prod: "xlblsuntdaoqhkayufrn",
};
export const QA_ROLES = ["admin", "manager", "kam", "msl", "rep", "doctor", "support", "patient"] as const;
export type QaRole = (typeof QA_ROLES)[number];
const COUNTRY = "MX";
const URLS: Record<QaTarget, string> = {
  dev: "https://pwa-dev.neosleepcare.com",
  prod: "https://pwa.neosleepcare.com",
};

export function qaEmail(role: QaRole): string {
  return `qa+ns.${role}.mx@neosleepcare.com`;
}

interface AccountEntry {
  email: string;
  password?: string;
  scope: string;
  note?: string;
}
type AccountsFile = {
  tenant?: string;
  url_dev?: string;
  url_prod?: string;
  accounts?: Record<string, AccountEntry>;
  prod?: Record<string, AccountEntry>;
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

/** Throws unless DATABASE_URL points at the Supabase project this target means. */
export function assertTarget(target: QaTarget, databaseUrl: string | undefined): void {
  const ref = SUPABASE_REF[target];
  if (!databaseUrl || !databaseUrl.includes(ref)) {
    throw new Error(`DATABASE_URL does not point at the ${target} database (project ${ref}); refusing to seed.`);
  }
  const other = SUPABASE_REF[target === "dev" ? "prod" : "dev"];
  if (databaseUrl.includes(other)) throw new Error(`DATABASE_URL also names the ${other} project; refusing to seed.`);
}

async function setPlatformSupport(client: Pick<Pool, "query">, email: string, name: string): Promise<void> {
  await client.query(
    `UPDATE platform.users SET is_active = true, updated_at = now()
      WHERE lower(email) = lower($1) AND role = 'support' AND NOT is_active`,
    [email]
  );
  await client.query(
    `INSERT INTO platform.users (email, name, role)
     SELECT lower($1), $2, 'support'
      WHERE NOT EXISTS (SELECT 1 FROM platform.users WHERE lower(email) = lower($1))`,
    [email, name]
  );
}

/** Creates the staff login, or re-applies password, role, scope and status when it already exists. */
async function upsertStaff(
  client: PoolClient,
  email: string,
  role: StaffRole,
  hash: string,
  scopeTerritoryId: string | null
): Promise<string> {
  const created = await insertStaffUser(
    client, email, "QA", role, role, hash, false, null, null, scopeTerritoryId, null, COUNTRY
  );
  const row = await client.query<{ id: string }>(
    `SELECT u.id FROM users u JOIN identities i ON i.id = u.identity_id WHERE lower(i.email) = lower($1)`,
    [email]
  );
  const userId = created?.id ?? row.rows[0]?.id;
  if (!userId) throw new Error(`could not create or find ${email}`);
  if (!created) {
    await client.query(
      `UPDATE users SET password_hash = $2, force_password_change = false, status = 'active',
              deleted_at = NULL, updated_at = now() WHERE id = $1`,
      [userId, hash]
    );
    await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await client.query(
      `INSERT INTO user_roles (user_id, role, territory_id)
       VALUES ($1, $2, COALESCE($3, (SELECT id FROM territory WHERE kind = 'global' LIMIT 1)))`,
      [userId, role, scopeTerritoryId]
    );
  }
  return userId;
}

async function ensurePatient(client: PoolClient, email: string): Promise<void> {
  const existing = await client.query(
    `SELECT 1 FROM patient p JOIN identities i ON i.id = p.identity_id WHERE lower(i.email) = lower($1)`,
    [email]
  );
  if (existing.rows.length > 0) return;
  await insertPatient(client, { first_name: "QA", last_name: "patient", email, region: COUNTRY, country_code: COUNTRY });
}

/** Seeds every QA role into the DB DATABASE_URL points at. The CLI wrapper below guards the target first. */
export async function seedQaAccounts(target: QaTarget, file: string): Promise<void> {
  const data: AccountsFile = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as AccountsFile) : {};
  const slug = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
  // dev keeps its entries under "accounts" (the pre-existing shape), prod under "prod".
  const bucket: Record<string, AccountEntry> = (target === "dev" ? (data.accounts ??= {}) : (data.prod ??= {}));

  for (const role of QA_ROLES) {
    const email = qaEmail(role);
    const password = bucket[role]?.password ?? crypto.randomBytes(18).toString("base64url");
    const hash = await bcrypt.hash(password, 12);
    await withTenant(slug, async (client) => {
      const scopeTerritory = await getCountryTerritoryId(client, COUNTRY);
      if (role === "patient") {
        await ensurePatient(client, email);
      } else {
        // admin stays global (it manages every market); every other role is MX-scoped.
        await upsertStaff(client, email, role, hash, role === "admin" ? null : scopeTerritory);
        if (role === "doctor") {
          const p = await insertPractitioner(client, {
            first_name: "QA", last_name: role, email, region: COUNTRY, country_code: COUNTRY, status: "active",
          });
          const linked = await client.query(
            `SELECT 1 FROM users u JOIN practitioner pr ON pr.identity_id = u.identity_id WHERE pr.id = $1 AND u.deleted_at IS NULL`,
            [p.id]
          );
          if (linked.rows.length === 0) throw new Error("QA doctor login is not linked to its practitioner record");
        }
      }
    });
    if (role === "support") {
      await setPlatformSupport(getDb(), email, "QA support");
    }
    bucket[role] = {
      email,
      ...(role === "patient" ? { note: "record only: patient login is not built yet" } : { password }),
      scope: role === "admin" ? "global" : COUNTRY,
    };
    console.log(`[seed-qa-users] ${target} ${role}: ${email}`);
  }

  data.tenant = slug;
  data[target === "dev" ? "url_dev" : "url_prod"] = URLS[target];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  console.log(`[seed-qa-users] done; credentials in ${file}`);
}

async function main(): Promise<void> {
  const target = arg("--target");
  if (target !== "dev" && target !== "prod") throw new Error("Pass --target dev|prod");
  assertTarget(target, process.env.DATABASE_URL);
  await seedQaAccounts(target, path.resolve(arg("--out") ?? "../../.claude/local/qa-accounts.json"));
}

if (process.argv[1]?.endsWith("seed-qa-users.ts")) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed-qa-users] failed:", err);
      process.exit(1);
    });
}
