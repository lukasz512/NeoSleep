import { beforeEach, describe, expect, it } from "vitest";
import { clearWorkDraft, isBlankDraft, loadWorkDraft, saveWorkDraft, type WorkDraft } from "./useWorkDraft";
import { deviceLabel, formatCaptureContext, withCaptureContext } from "./useWorkCaptureContext";

const draft: WorkDraft = { team: "CORE", note: "n", title: "T", problem: "P", change: "", done_when: "" };

describe("work draft", () => {
  beforeEach(() => localStorage.clear());

  it("@CORE-584 AC3 @CORE-595 AC1 keeps the text, brings it back and clears it", () => {
    saveWorkDraft(draft);
    expect(loadWorkDraft()).toEqual(draft);
    clearWorkDraft();
    expect(loadWorkDraft()).toBeNull();
  });

  it("@CORE-595 AC1 a blank draft is not stored and a broken one is ignored", () => {
    saveWorkDraft({ ...draft, note: "", title: "", problem: "" });
    expect(loadWorkDraft()).toBeNull();
    expect(isBlankDraft({ ...draft, note: " ", title: "", problem: "" })).toBe(true);
    localStorage.setItem("app-work-draft", "{oops");
    expect(loadWorkDraft()).toBeNull();
  });
});

describe("capture context", () => {
  const input = { version: "1.2.3.45", screen: "/patients", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit", width: 390, height: 844 };

  it("@CORE-595 AC3 names version, screen, device and viewport", () => {
    expect(formatCaptureContext(input)).toBe("> Context: app 1.2.3.45 · came from /patients · iPhone, iOS 17.4 · 390x844");
    expect(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0")).toBe("Chrome 120 on Mac");
  });

  it("@CORE-595 AC3 adds the line once", () => {
    const line = formatCaptureContext(input);
    const once = withCaptureContext("It broke", line);
    expect(once).toBe(`It broke\n\n${line}`);
    expect(withCaptureContext(once, line)).toBe(once);
  });
});
