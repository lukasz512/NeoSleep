import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import { app } from "../server.js";
import { getDb } from "../db.js";
import { getWorkItemByExternalRef } from "../db/workBoard.js";
import { errorTicketRef, forwardErrorTicket, queueErrorTicket } from "../services/errorTickets.js";

/**
 * CORE-350 D2: the board lives on prod, so the dev API posts its error tickets to the prod API
 * instead of writing to its own (frozen) board tables.
 */
const TOKEN = `agent-errors-${Date.now()}`;
const URL_PATH = "/api/v1/platform/work/error-reports";
const RUN = `${Date.now()}`;
let prevHash: string | undefined;

function row(tag: string) {
  return {
    level: "error",
    message: `CORE-350 remote error ${tag} ${RUN}`,
    source: "api",
    env: "dev",
  } as const;
}

describe("remote error reports", () => {
  beforeAll(async () => {
    // Leftovers from earlier or aborted runs would trip the 10-per-hour flood guard.
    await getDb().query("DELETE FROM platform.work_item WHERE external_ref LIKE 'diag:api:hash-%'");
    prevHash = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = createHash("sha256").update(TOKEN).digest("hex");
  });
  afterAll(async () => {
    // Each run opens real tickets; leaving them behind trips the 10-per-hour flood guard on reruns.
    await getDb().query("DELETE FROM platform.work_item WHERE external_ref LIKE 'diag:api:hash-%'");
    if (prevHash === undefined) delete process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    else process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = prevHash;
  });

  it("@CORE-350 AC8 the agent token opens a ticket on this board for a reported error", async () => {
    const hash = `hash-route-${RUN}`;
    const res = await request(app).post(URL_PATH).set("X-Agent-Token", TOKEN).send({ row: row("route"), hash });
    expect(res.status).toBe(202);
    const item = await getWorkItemByExternalRef(errorTicketRef("api", hash));
    expect(item).toBeTruthy();
  });

  it("@CORE-350 AC8 a second hash in the list opens the route too, the first keeps working", async () => {
    const second = `agent-second-${RUN}`;
    const first = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = `${first},${createHash("sha256").update(second).digest("hex")}`;
    try {
      for (const [token, tag] of [[second, "second"], [TOKEN, "first"]] as const) {
        const res = await request(app).post(URL_PATH).set("X-Agent-Token", token).send({ row: row(tag), hash: `hash-list-${tag}-${RUN}` });
        expect(res.status).toBe(202);
      }
    } finally {
      process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = first;
    }
  });

  it("@CORE-350 AC8 refuses a request without the agent token and a malformed body", async () => {
    const anon = await request(app).post(URL_PATH).send({ row: row("anon"), hash: "x" });
    expect([401, 403]).toContain(anon.status);
    const bad = await request(app).post(URL_PATH).set("X-Agent-Token", TOKEN).send({ row: { level: "error" } });
    expect(bad.status).toBe(400);
  });

  it("@CORE-350 AC8 the forwarder posts the row and hash with the agent token", async () => {
    const seen: { url?: string; token?: string | string[]; body?: string } = {};
    const server: Server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        seen.url = req.url;
        seen.token = req.headers["x-agent-token"];
        seen.body = body;
        res.statusCode = 202;
        res.end("{}");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const port = (server.address() as AddressInfo).port;
      await forwardErrorTicket({ url: `http://127.0.0.1:${port}`, token: "t0k" }, row("fwd"), {
        id: "1",
        isNew: true,
        hash: "h1",
      });
      expect(seen.url).toBe(URL_PATH);
      expect(seen.token).toBe("t0k");
      expect(JSON.parse(seen.body ?? "{}")).toMatchObject({ hash: "h1", row: { message: row("fwd").message } });
    } finally {
      server.close();
    }
  });

  it("@CORE-350 AC8 the forwarder throws when the board answers with an error", async () => {
    const server = createServer((_req, res) => {
      res.statusCode = 500;
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const port = (server.address() as AddressInfo).port;
      await expect(
        forwardErrorTicket({ url: `http://127.0.0.1:${port}`, token: "t" }, row("err"), { id: "1", isNew: true, hash: "h2" }),
      ).rejects.toThrow(/500/);
    } finally {
      server.close();
    }
  });

  it("@CORE-350 AC8 queueErrorTicket does not write locally when a remote board is configured", async () => {
    const hash = `hash-queue-${RUN}`;
    const prevUrl = process.env.BOARD_REMOTE_URL;
    const prevTok = process.env.BOARD_REMOTE_AGENT_TOKEN;
    process.env.BOARD_REMOTE_URL = "http://127.0.0.1:1";
    process.env.BOARD_REMOTE_AGENT_TOKEN = "t";
    try {
      queueErrorTicket(row("queue"), { id: "1", isNew: true, hash });
      await new Promise((r) => setTimeout(r, 300));
      expect(await getWorkItemByExternalRef(errorTicketRef("api", hash))).toBeFalsy();
    } finally {
      if (prevUrl === undefined) delete process.env.BOARD_REMOTE_URL;
      else process.env.BOARD_REMOTE_URL = prevUrl;
      if (prevTok === undefined) delete process.env.BOARD_REMOTE_AGENT_TOKEN;
      else process.env.BOARD_REMOTE_AGENT_TOKEN = prevTok;
    }
  });
});
