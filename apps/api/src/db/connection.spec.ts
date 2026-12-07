import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// CORE-266: runtime queries use the transaction pooler when DATABASE_POOL_URL is set;
// the migration runner always keeps a session-mode connection on DATABASE_URL.
describe("db connection URLs", () => {
  const saved = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env.DATABASE_URL = "postgresql://u:p@session.example:5432/db";
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  async function hostOf(pool: { options: { connectionString?: string } }): Promise<string> {
    return new URL(pool.options.connectionString ?? "").port;
  }

  it("getDb prefers DATABASE_POOL_URL", async () => {
    process.env.DATABASE_POOL_URL = "postgresql://u:p@pool.example:6543/db";
    const { getDb } = await import("./connection.js");
    const pool = getDb();
    expect(await hostOf(pool)).toBe("6543");
    await pool.end();
  });

  it("getDb falls back to DATABASE_URL when no pool URL is set", async () => {
    delete process.env.DATABASE_POOL_URL;
    const { getDb } = await import("./connection.js");
    const pool = getDb();
    expect(await hostOf(pool)).toBe("5432");
    await pool.end();
  });

  it("createSessionPool always uses DATABASE_URL", async () => {
    process.env.DATABASE_POOL_URL = "postgresql://u:p@pool.example:6543/db";
    const { createSessionPool } = await import("./connection.js");
    const pool = createSessionPool();
    expect(await hostOf(pool)).toBe("5432");
    await pool.end();
  });
});

// CORE-378: pg-pool detaches its own error listener while a client is checked out. If
// Supabase drops the connection then (between two queries of a transaction), the client
// emitted an unhandled 'error' -> uncaughtException -> exit(1) -> 503 on prod (2026-12-07).
describe("db pool: dropped connection on a checked-out client (CORE-378)", () => {
  it("@CORE-378 AC1 does not raise an uncaught exception", async () => {
    vi.resetModules();
    const { getDb } = await import("./connection.js");
    const pool = getDb();
    const uncaught: Error[] = [];
    const onUncaught = (err: Error): void => {
      uncaught.push(err);
    };
    // Vitest fails the run on an unhandled error; capture it ourselves so we can assert.
    const previous = process.listeners("uncaughtException");
    process.removeAllListeners("uncaughtException");
    process.on("uncaughtException", onUncaught);
    try {
      const victim = await pool.connect();
      const { rows } = await victim.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      const killer = await pool.connect();
      await killer.query("SELECT pg_terminate_backend($1)", [rows[0]?.pid]);
      killer.release();
      await new Promise((resolve) => setTimeout(resolve, 300));
      victim.release(true);
      expect(uncaught).toEqual([]);
    } finally {
      process.removeListener("uncaughtException", onUncaught);
      for (const l of previous) process.on("uncaughtException", l);
      await pool.end();
    }
  });
});
