import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createHash } from "node:crypto";
import { app } from "../server.js";

/**
 * CORE-350 AC5: after the board moved to prod, the old API keeps the board readable but refuses
 * every write while WORK_BOARD_FROZEN=1.
 */
const TOKEN = `agent-freeze-${Date.now()}`;
const BASE = "/api/v1/platform/work";
let prevHash: string | undefined;
let prevFrozen: string | undefined;

describe("work board freeze", () => {
  beforeAll(() => {
    prevHash = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    prevFrozen = process.env.WORK_BOARD_FROZEN;
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = createHash("sha256").update(TOKEN).digest("hex");
  });
  afterAll(() => {
    if (prevHash === undefined) delete process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    else process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = prevHash;
    if (prevFrozen === undefined) delete process.env.WORK_BOARD_FROZEN;
    else process.env.WORK_BOARD_FROZEN = prevFrozen;
  });

  it("@CORE-350 AC5 refuses writes with 503 and keeps reads working while frozen", async () => {
    process.env.WORK_BOARD_FROZEN = "1";
    const write = await request(app)
      .post(`${BASE}/items`)
      .set("X-Agent-Token", TOKEN)
      .send({ team: "CORE", title: "must not be written" });
    expect(write.status).toBe(503);
    expect(write.body.error).toMatch(/frozen/i);

    const read = await request(app).get(`${BASE}/items`).set("X-Agent-Token", TOKEN);
    expect(read.status).not.toBe(503);
  });

  it("@CORE-350 AC5 lets writes through again when the flag is off", async () => {
    delete process.env.WORK_BOARD_FROZEN;
    const write = await request(app)
      .post(`${BASE}/items`)
      .set("X-Agent-Token", TOKEN)
      .send({});
    expect(write.status).not.toBe(503);
  });

  it("@CORE-586 AC2 tells the client the board is read-only, with a code on the refused write", async () => {
    process.env.WORK_BOARD_FROZEN = "1";
    const teams = await request(app).get(`${BASE}/teams`).set("X-Agent-Token", TOKEN);
    expect(teams.status).toBe(200);
    expect(teams.body.read_only).toBe(true);
    const write = await request(app)
      .post(`${BASE}/items`)
      .set("X-Agent-Token", TOKEN)
      .send({ team: "CORE", title: "must not be written" });
    expect(write.body.code).toBe("WORK_BOARD_READ_ONLY");
  });

  it("@CORE-586 AC2 reports a writable board as not read-only", async () => {
    delete process.env.WORK_BOARD_FROZEN;
    const teams = await request(app).get(`${BASE}/teams`).set("X-Agent-Token", TOKEN);
    expect(teams.body.read_only).toBe(false);
  });
});
