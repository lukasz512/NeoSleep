import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../env.js", () => ({
  AI_MODEL: "test-model",
  ANTHROPIC_API_KEY: "sk-ant-test-not-real",
  ANTHROPIC_WORKSPACE_ID: "wrkspc_test",
}));

import { askModel } from "./provider.js";

describe("askModel workspace header", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("@NEO-291 AC4 sends anthropic-workspace-id when ANTHROPIC_WORKSPACE_ID is set", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: { headers: Record<string, string> }) =>
        new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }], usage: {} }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await askModel("hi", "kb");
    const init = fetchMock.mock.calls[0]![1];
    expect(init.headers["anthropic-workspace-id"]).toBe("wrkspc_test");
  });
});
