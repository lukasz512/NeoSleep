import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

// Google Calendar and the mail provider are external services: they are replaced. The Express stack,
// the route and the tenant database are real, so "no lead is written" is checked against Postgres.
const bookSlot = vi.hoisted(() => vi.fn());
const sendContactEmail = vi.hoisted(() => vi.fn());
const sendDemoBookingConfirmationEmail = vi.hoisted(() => vi.fn());

vi.mock("../services/googleCalendar.js", async (orig) => ({
  ...(await orig<typeof import("../services/googleCalendar.js")>()),
  bookSlot,
}));
vi.mock("../mailer.js", async (orig) => ({
  ...(await orig<typeof import("../mailer.js")>()),
  sendContactEmail,
  sendDemoBookingConfirmationEmail,
}));

import { app } from "../server.js";
import { withTenant } from "../db.js";
import { cleanBrief } from "./booking.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";

function uniqueEmail(tag: string): string {
  return `qa-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function identitiesWithEmail(email: string): Promise<number> {
  return withTenant(TENANT_SLUG, async (client) => {
    const r = await client.query("SELECT count(*)::int AS n FROM identities WHERE email = $1", [email]);
    return r.rows[0].n as number;
  });
}

const slot = { start: "2032-01-05T09:00:00.000Z", end: "2032-01-05T09:30:00.000Z" };

beforeEach(() => {
  bookSlot.mockReset().mockResolvedValue({ ...slot, meetLink: "https://meet.example/abc" });
  sendContactEmail.mockReset().mockResolvedValue(undefined);
  sendDemoBookingConfirmationEmail.mockReset().mockResolvedValue(undefined);
});

describe("POST /api/v1/booking/book from the neoCRM page", () => {
  it("@CORE-627 AC5 books a 'Demo neoCRM' event, writes no NeoSleep lead and mails the neoCRM wording", async () => {
    const email = uniqueEmail("neocrm");
    const res = await request(app)
      .post("/api/v1/booking/book")
      .send({ ...slot, kind: "neocrm", lang: "es", firstName: "Ana", lastName: "Ruiz", email, institution: "Clinica Sur", brief: ["onboarding", "branding"] });

    expect(res.status).toBe(201);
    expect(bookSlot).toHaveBeenCalledWith(expect.objectContaining({ kind: "neocrm", email }));
    expect(await identitiesWithEmail(email)).toBe(0);
    expect(sendDemoBookingConfirmationEmail).toHaveBeenCalledWith(
      email,
      expect.objectContaining({ meetLink: "https://meet.example/abc" }),
      expect.objectContaining({ language: "mx" }),
      "neocrm"
    );
    const rows = sendContactEmail.mock.calls[0][1] as [string, string][];
    expect(sendContactEmail.mock.calls[0][0]).toMatch(/neoCRM/);
    expect(rows).toContainEqual(["Brief", "onboarding, branding"]);
  });

  it("@CORE-627 AC5 the visitor still gets the confirmation when the internal notification fails", async () => {
    sendContactEmail.mockRejectedValueOnce(new Error("resend down"));
    const email = uniqueEmail("neocrm-notify");
    const res = await request(app).post("/api/v1/booking/book").send({ ...slot, kind: "neocrm", firstName: "Ana", lastName: "Ruiz", email, institution: "X" });
    expect(res.status).toBe(201);
    expect(sendDemoBookingConfirmationEmail).toHaveBeenCalledTimes(1);
  });

  it("@CORE-627 AC2 an empty or malformed brief is safe", async () => {
    expect(cleanBrief(undefined)).toEqual([]);
    expect(cleanBrief("onboarding")).toEqual([]);
    expect(cleanBrief([1, null, " a ", ""])).toEqual(["a"]);
    expect(cleanBrief(Array.from({ length: 30 }, (_, i) => `s${i}`))).toHaveLength(12);

    const res = await request(app)
      .post("/api/v1/booking/book")
      .send({ ...slot, kind: "neocrm", lang: "en", firstName: "Bo", lastName: "Li", email: uniqueEmail("nobrief"), institution: "X" });
    expect(res.status).toBe(201);
    expect(sendContactEmail.mock.calls[0][1]).toContainEqual(["Brief", "—"]);
  });

  it("@CORE-627 AC6 a booking without kind still writes the NeoSleep lead and keeps the NeoSleep mail", async () => {
    const email = uniqueEmail("neosleep");
    const res = await request(app)
      .post("/api/v1/booking/book")
      .send({ ...slot, firstName: "Ola", lastName: "Kowalska", email, institution: "Dental PL", countryCode: "PL" });

    expect(res.status).toBe(201);
    expect(bookSlot).toHaveBeenCalledWith(expect.not.objectContaining({ kind: "neocrm" }));
    expect(await identitiesWithEmail(email)).toBe(1);
    expect(sendDemoBookingConfirmationEmail).toHaveBeenCalledWith(email, expect.anything(), expect.anything());
  });

  it("@CORE-627 AC5 the alfredjan.com origin may call the booking routes, and only those", async () => {
    const ok = await request(app).options("/api/v1/booking/book").set("Origin", "https://alfredjan.com").set("Access-Control-Request-Method", "POST");
    expect(ok.headers["access-control-allow-origin"]).toBe("https://alfredjan.com");
    expect(ok.headers["access-control-allow-credentials"]).toBeUndefined();

    const other = await request(app).options("/api/v1/auth/login").set("Origin", "https://alfredjan.com").set("Access-Control-Request-Method", "POST");
    expect(other.headers["access-control-allow-origin"]).not.toBe("https://alfredjan.com");
  });
});
