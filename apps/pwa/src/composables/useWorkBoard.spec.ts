import { describe, it, expect } from "vitest";
import { asChecklist, checklistLines, checklistProgress, groupByStatus, toggleChecklistLine } from "./useWorkBoard";
import type { WorkItem, WorkStatus } from "../types/workBoard";

/** "Done when" is a markdown task list (CORE-195): the dialog ticks it, the card counts it. */
describe("Done-when checklist", () => {
  const TEXT = "- [ ] Report delivered\n- [x] Legal assessment written\n\nNotes stay as they are";

  it("reads the task lines with their line numbers", () => {
    expect(checklistLines(TEXT)).toEqual([
      { line: 0, text: "Report delivered", done: false },
      { line: 1, text: "Legal assessment written", done: true },
    ]);
    expect(checklistLines(null)).toEqual([]);
  });

  it("counts done of total, and nothing when there is no task line", () => {
    expect(checklistProgress(TEXT)).toEqual({ done: 1, total: 2 });
    expect(checklistProgress("- [X] upper case counts\n* [ ] star bullets too")).toEqual({ done: 1, total: 2 });
    expect(checklistProgress("Just prose")).toBeNull();
    expect(checklistProgress(null)).toBeNull();
  });

  it("ticks and unticks one line, leaving the rest byte for byte", () => {
    const ticked = toggleChecklistLine(TEXT, 0);
    expect(ticked).toBe("- [x] Report delivered\n- [x] Legal assessment written\n\nNotes stay as they are");
    expect(toggleChecklistLine(ticked, 1)).toBe("- [x] Report delivered\n- [ ] Legal assessment written\n\nNotes stay as they are");
    expect(toggleChecklistLine(TEXT, 3)).toBe(TEXT);
  });

  it("turns plain lines and bullets into open tasks, keeping ticked ones and blank lines", () => {
    expect(asChecklist("Report delivered\n- Legal written\n- [x] Done already\n\n  ")).toBe(
      "- [ ] Report delivered\n- [ ] Legal written\n- [x] Done already",
    );
    expect(asChecklist("")).toBe("");
  });
});

function boardItem(key: string, status: WorkStatus): WorkItem {
  return {
    id: key, key, team_key: "CORE", number: 1, title: key, problem: null, change: null, done_when: null,
    status, priority: 0, labels: [], links: [], branch: null, assignee: null, due_date: null, source: "manual",
    created_at: "2026-11-10T10:00:00Z", updated_at: "2026-11-10T10:00:00Z", status_changed_at: "2026-11-10T10:00:00Z", completed_at: null,
    git_state: null, git_sha: null, git_checked_at: null,
    verify_state: null, verify_checked_at: null, verify_run_url: null, verify_results: null, fix_item: null,
  };
}

describe("groupByStatus (CORE-289)", () => {
  it("does not crash on a status this bundle does not know, and still groups the rest", () => {
    // The board's DB is shared by dev and prod: a dev API can write a stage (here "verifying"
    // before prod had it) that an older client has no column for. The cast stands in for that
    // untyped API payload.
    const unknown = boardItem("CORE-2", "shipped_later" as WorkStatus);
    const groups = groupByStatus([boardItem("CORE-1", "approved"), unknown]);
    expect(groups.approved.map((i) => i.key)).toEqual(["CORE-1"]);
    expect(Object.values(groups).flat().map((i) => i.key)).toEqual(["CORE-1"]);
  });
});
