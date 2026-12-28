import { describe, it, expect, vi, afterEach } from "vitest";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("./useApi", () => ({ apiFetch, backgroundApiFetch: vi.fn() }));
vi.mock("./useWorkAttachments", async (orig) => ({ ...(await orig<typeof import("./useWorkAttachments")>()), extractVideoFrames: vi.fn(async () => [new File(["f"], "r-frame-1.png", { type: "image/png" })]) }));

import { uploadWorkAttachment } from "./useWorkBoard";

function json(body: unknown, status = 201): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  apiFetch.mockReset();
});

describe("uploadWorkAttachment with a recording (CORE-590)", () => {
  it("@CORE-590 AC2 asks for a signed URL, sends the bytes there, records it and attaches the frames", async () => {
    const video = { id: "vid-1", kind: "video" };
    apiFetch
      .mockResolvedValueOnce(json({ path: "work-board/i/x-r.mov", upload_url: "https://storage.test/put" }))
      .mockResolvedValueOnce(json({ attachment: video }))
      .mockResolvedValueOnce(json({ attachment: { id: "f1", kind: "frame" } }));
    const put = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", put);

    const file = new File(["video"], "r.mov", { type: "video/quicktime" });
    const result = await uploadWorkAttachment("CORE-1", file);

    expect(result).toEqual(video);
    expect(put).toHaveBeenCalledWith("https://storage.test/put", expect.objectContaining({ method: "PUT", body: file }));
    const urls = apiFetch.mock.calls.map((c) => c[0] as string);
    expect(urls[0]).toMatch(/attachments\/video-upload$/);
    expect(urls[1]).toMatch(/attachments\/video$/);
    expect(urls[2]).toMatch(/attachments$/);
    expect((apiFetch.mock.calls[2]![1] as { body: FormData }).body.get("parent")).toBe("vid-1");
  });

  it("@CORE-590 AC2 stops before recording when storage refuses the bytes", async () => {
    apiFetch.mockResolvedValueOnce(json({ path: "p", upload_url: "https://storage.test/put" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    await expect(uploadWorkAttachment("CORE-1", new File(["v"], "r.mp4", { type: "video/mp4" }))).rejects.toBeDefined();
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});
