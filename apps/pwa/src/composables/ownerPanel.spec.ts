import { describe, it, expect } from "vitest";
import type { WorkItem } from "../types/workBoard";
import { buildWaitingRows, countDoneThisWeek, STALE_AFTER_DAYS } from "./ownerPanel";

const NOW = new Date("2026-12-20T12:00:00Z");
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function item(over: Partial<WorkItem> & { key: string }): WorkItem {
  return {
    id: over.key, team_key: "CORE", number: 1, title: `Title ${over.key}`, problem: null, change: null, done_when: null,
    status: "building", priority: 0, labels: [], links: [], branch: null, assignee: null, due_date: null, source: "web",
    created_at: daysAgo(10), updated_at: daysAgo(1), status_changed_at: daysAgo(1), completed_at: null,
    git_state: null, git_sha: null, git_checked_at: null, verify_state: null, verify_checked_at: null, verify_run_url: null,
    ...over,
  } as WorkItem;
}

describe("owner Panel Development rows (CORE-670)", () => {
  it("@CORE-670 AC1 lists Needs Review items still waiting for review, oldest first", () => {
    const rows = buildWaitingRows(
      [
        item({ key: "CORE-2", status: "needs_review", status_changed_at: daysAgo(1) }),
        item({ key: "CORE-1", status: "needs_review", status_changed_at: daysAgo(3) }),
        item({ key: "CORE-3", status: "needs_review", git_state: "dev", status_changed_at: daysAgo(9) }),
        item({ key: "CORE-4", status: "building", status_changed_at: daysAgo(9) }),
      ],
      NOW
    );
    expect(rows.map((r) => r.key)).toEqual(["CORE-1", "CORE-2"]);
    expect(rows[0]).toMatchObject({ kind: "artifact", title: "Title CORE-1", ageDays: 3 });
  });

  it("@CORE-670 AC1 a held item stays in the list even when its code landed", () => {
    const rows = buildWaitingRows([item({ key: "CORE-5", status: "needs_review", git_state: "dev", labels: ["hold"] })], NOW);
    expect(rows.map((r) => r.key)).toEqual(["CORE-5"]);
  });

  it("@CORE-670 AC2 decision and form labels become their own rows, whatever the status", () => {
    const rows = buildWaitingRows(
      [
        item({ key: "CORE-6", status: "to_spec", labels: ["decision"], status_changed_at: daysAgo(2) }),
        item({ key: "CORE-7", status: "approved", labels: ["form"], status_changed_at: daysAgo(4) }),
      ],
      NOW
    );
    expect(rows.map((r) => [r.key, r.kind])).toEqual([["CORE-7", "form"], ["CORE-6", "decision"]]);
  });

  it("@CORE-670 AC4 flags an item waiting five days or more", () => {
    const rows = buildWaitingRows(
      [
        item({ key: "CORE-8", status: "needs_review", status_changed_at: daysAgo(STALE_AFTER_DAYS) }),
        item({ key: "CORE-9", status: "needs_review", status_changed_at: daysAgo(STALE_AFTER_DAYS - 1) }),
      ],
      NOW
    );
    expect(rows.map((r) => [r.key, r.stale])).toEqual([["CORE-8", true], ["CORE-9", false]]);
  });

  it("@CORE-670 AC3 counts only items completed within the last 7 days as done this week", () => {
    const done = [item({ key: "A", completed_at: daysAgo(2) }), item({ key: "B", completed_at: daysAgo(8) }), item({ key: "C", completed_at: null })];
    expect(countDoneThisWeek(done, NOW)).toBe(1);
  });
});
