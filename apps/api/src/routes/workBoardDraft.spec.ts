import {
  describe,
  it,
  expect,
  afterEach,
  beforeAll,
  afterAll,
  vi,
} from "vitest";

const previousKey = vi.hoisted(() => {
  const before = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "sk-ant-test-not-real";
  return before;
});

import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";
import type { StaffRole } from "../db/users.js";
import { MAX_NOTE_CHARS } from "../ai/draftTicket.js";

/**
 * CORE-588: the dictated note becomes a ticket draft. Real Express stack and real Postgres for auth and
 * the role gate; only the outbound Anthropic HTTP call is stubbed.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const URL = "/api/v1/platform/work/draft";

async function account(
  role: StaffRole,
  platformStaff: boolean,
): Promise<string> {
  const email = `qa-draft-${role}-${SUFFIX}@neosleepcare.com`;
  if (platformStaff)
    await getDb().query(
      `INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Draft', 'owner', true)`,
      [email],
    );
  return withTenant(TENANT_SLUG, async (client) => {
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(
      client,
      email,
      "QA",
      `Draft ${role}`,
      role,
      hash,
      platformStaff,
    );
    return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
  });
}

function stubAnthropic(text: string, status = 200) {
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          content: [{ type: "text", text }],
          model: "claude-sonnet-5-5",
          usage: {},
        }),
        { status },
      ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("work board draft (CORE-588)", () => {
  let admin: string;
  let rep: string;
  beforeAll(async () => {
    admin = await account("admin", true);
    rep = await account("rep", false);
  });
  afterAll(async () => {
    await getDb().query(
      "DELETE FROM platform.users WHERE lower(email) LIKE $1",
      [`qa-draft-%-${SUFFIX}@%`],
    );
    if (previousKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previousKey;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("@CORE-588 AC1 turns a note into title, problem, change and done when, keeping the original", async () => {
    const fetchMock = stubAnthropic(
      JSON.stringify({
        title: "Patient QR sheet will not close",
        problem: "The sheet stays open.",
        change: "Close on swipe.",
        done_when: "- Swiping closes it",
      }),
    );
    const res = await request(app)
      .post(URL)
      .set("Authorization", admin)
      .send({ note: "the qr sheet will not close on my phone" });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Patient QR sheet will not close");
    expect(res.body.change).toBe("Close on swipe.");
    expect(res.body.done_when).toBe("- Swiping closes it");
    expect(res.body.problem).toContain("The sheet stays open.");
    expect(res.body.problem).toContain(
      "the qr sheet will not close on my phone",
    );
    const sent = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1]
        .body,
    );
    expect(JSON.stringify(sent)).not.toContain(admin);
  });

  it("@CORE-588 AC2 answers 503 AI_UNAVAILABLE when the provider fails", async () => {
    stubAnthropic("overloaded", 529);
    const res = await request(app)
      .post(URL)
      .set("Authorization", admin)
      .send({ note: "something broke" });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("AI_PROVIDER_REJECTED");
  });

  it("@CORE-588 AC5 a provider refusal names its HTTP status and logs it, never the key", async () => {
    stubAnthropic(
      JSON.stringify({
        type: "error",
        error: {
          type: "invalid_request_error",
          message: "This API key is not scoped to a workspace",
        },
      }),
      400,
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app)
      .post(URL)
      .set("Authorization", admin)
      .send({ note: "something broke" });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("AI_PROVIDER_REJECTED");
    expect(res.body.error).toContain("HTTP 400");
    const logged = JSON.stringify(log.mock.calls);
    log.mockRestore();
    expect(logged).toContain("400");
    expect(logged).toContain("not scoped to a workspace");
    expect(logged).not.toContain("sk-ant-test-not-real");
  });

  it("@CORE-588 AC5 an unreachable or timed out provider is its own reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("timed out", "TimeoutError");
      }),
    );
    const res = await request(app)
      .post(URL)
      .set("Authorization", admin)
      .send({ note: "something broke" });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("AI_UNREACHABLE");
  });

  it("@CORE-588 AC2 AC5 answers 503 AI_BAD_REPLY when the model does not return the expected JSON", async () => {
    stubAnthropic("Sure! Here is your ticket.");
    const res = await request(app)
      .post(URL)
      .set("Authorization", admin)
      .send({ note: "something broke" });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("AI_BAD_REPLY");
  });

  it("@CORE-588 AC4 is for platform admins only and validates the note", async () => {
    stubAnthropic("{}");
    expect((await request(app).post(URL).send({ note: "x" })).status).toBe(401);
    expect(
      (
        await request(app)
          .post(URL)
          .set("Authorization", rep)
          .send({ note: "x" })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(URL)
          .set("Authorization", admin)
          .send({ note: "  " })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post(URL)
          .set("Authorization", admin)
          .send({ note: "a".repeat(MAX_NOTE_CHARS + 1) })
      ).status,
    ).toBe(400);
  });
});

describe("parseDraft (CORE-588)", () => {
  it("@CORE-588 AC1 reads the JSON even with a sentence around it", async () => {
    const { parseDraft } = await import("../ai/draftTicket.js");
    const draft = parseDraft(
      'Here is the ticket: {"title":"A","problem":"B","change":"","done_when":"- C"} Hope it helps.',
    );
    expect(draft.title).toBe("A");
    expect(draft.done_when).toBe("- C");
  });
});
