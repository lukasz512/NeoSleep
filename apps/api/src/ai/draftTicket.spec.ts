import { describe, it, expect, vi } from "vitest";

// No key on this server: the failure must say so, and nothing may leave the process.
vi.mock("../env.js", () => ({
  AI_MODEL: "claude-sonnet-5-5",
  ANTHROPIC_API_KEY: undefined,
  ANTHROPIC_WORKSPACE_ID: undefined,
}));

import { draftTicket } from "./draftTicket.js";
import { AiUnavailableError } from "./provider.js";

describe("draftTicket without a key (CORE-588)", () => {
  it("@CORE-588 AC6 says the AI is not configured, without calling the provider", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const err = await draftTicket("a note").catch((e: unknown) => e);
    vi.unstubAllGlobals();
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect((err as AiUnavailableError).reason).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
