import { describe, it, expect } from "vitest";
import {
  badgeLabel,
  formatGroupLabel,
  formatNotificationTime,
  groupNotifications,
  swipeOutcome,
  SWIPE_READ_DISTANCE,
  type FeedItem,
} from "./notificationFeed";

// Local wall-clock times: the buckets follow the user's own day.
const NOW = new Date(2026, 9, 4, 15, 0); // 4 Oct 2026, 15:00 local

function item(id: string, at: Date, extra: Partial<FeedItem> = {}): FeedItem {
  return { id, createdAt: at.toISOString(), readAt: null, actions: [], ...extra };
}

const CALL = [{ kind: "call" as const, href: "tel:+48600000000" }];

describe("groupNotifications (CORE-4)", () => {
  it("@NEO-322 AC1 one section per local day: Today, Yesterday, then each older day", () => {
    const groups = groupNotifications(
      [
        item("today", new Date(2026, 9, 4, 0, 5)),
        item("act", new Date(2026, 9, 1, 9, 0), { actions: CALL }),
        item("yesterday-late", new Date(2026, 9, 3, 23, 59)),
        item("yesterday-early", new Date(2026, 9, 3, 0, 0)),
        item("earlier", new Date(2026, 9, 2, 23, 59)),
      ],
      NOW,
    );
    expect(groups.map((g) => [g.key, g.kind, g.items.map((i) => i.id)])).toEqual([
      ["2026-10-04", "today", ["today"]],
      ["2026-10-03", "yesterday", ["yesterday-late", "yesterday-early"]],
      ["2026-10-02", "date", ["earlier"]],
      ["2026-10-01", "date", ["act"]],
    ]);
  });

  it("@NEO-322 AC1 a day without a notification has no section, newest first inside each", () => {
    const groups = groupNotifications(
      [item("old", new Date(2026, 9, 4, 8, 0)), item("new", new Date(2026, 9, 4, 14, 0)), item("far", new Date(2026, 8, 20, 9, 0))],
      NOW,
    );
    expect(groups.map((g) => g.key)).toEqual(["2026-10-04", "2026-09-20"]);
    expect(groups[0]!.items.map((i) => i.id)).toEqual(["new", "old"]);
  });

  it("@NEO-322 AC1 headings read Today, Yesterday, then a short date (year only when it differs)", () => {
    const labels = { today: "Today", yesterday: "Yesterday" };
    const [t, y, d, last] = groupNotifications(
      [
        item("a", new Date(2026, 9, 4, 9, 0)),
        item("b", new Date(2026, 9, 3, 9, 0)),
        item("c", new Date(2026, 9, 2, 9, 0)),
        item("d", new Date(2025, 11, 12, 9, 0)),
      ],
      NOW,
    );
    const label = (g: typeof t) => formatGroupLabel(g!, NOW, "en-GB", labels);
    expect([label(t), label(y)]).toEqual(["Today", "Yesterday"]);
    expect(label(d)).toBe("Fri 2 Oct");
    expect(label(last)).toBe("Fri 12 Dec 2025");
  });

  it("@NEO-322 AC2 under a day heading an older row shows the clock time, not a date", () => {
    const labels = { now: "now", minutes: (n: number) => `${n} min` };
    expect(formatNotificationTime(new Date(2026, 9, 2, 9, 5).toISOString(), NOW, "en-GB", labels, { clockOnly: true })).toBe("09:05");
  });
});

describe("formatNotificationTime (CORE-4)", () => {
  const labels = { now: "now", minutes: (n: number) => `${n} min` };
  const fmt = (at: Date) => formatNotificationTime(at.toISOString(), NOW, "en-GB", labels);

  it("says 'now' under a minute and '12 min' under an hour", () => {
    expect(fmt(new Date(2026, 9, 4, 14, 59, 30))).toBe("now");
    expect(fmt(new Date(2026, 9, 4, 14, 48))).toBe("12 min");
    expect(fmt(new Date(2026, 9, 4, 14, 0, 1))).toBe("59 min");
  });

  it("shows the clock time for the rest of today", () => {
    expect(fmt(new Date(2026, 9, 4, 9, 5))).toBe("09:05");
  });

  it("shows a short date for older days, with the year only when it differs", () => {
    expect(fmt(new Date(2026, 9, 3, 18, 0))).toBe("3 Oct");
    expect(fmt(new Date(2025, 11, 30, 18, 0))).toBe("30 Dec 2025");
  });

  it("returns an empty string for an unparseable date", () => {
    expect(formatNotificationTime("nope", NOW, "en-GB", labels)).toBe("");
  });
});

describe("badgeLabel (CORE-4)", () => {
  it("is empty at 0, the number up to 9, then 9+", () => {
    expect(badgeLabel(0)).toBe("");
    expect(badgeLabel(1)).toBe("1");
    expect(badgeLabel(9)).toBe("9");
    expect(badgeLabel(10)).toBe("9+");
    expect(badgeLabel(120)).toBe("9+");
  });
});

describe("swipeOutcome (CORE-4)", () => {
  it("marks read past 72 px to the left; anything shorter springs back", () => {
    expect(SWIPE_READ_DISTANCE).toBe(72);
    expect(swipeOutcome(-72)).toBe("read");
    expect(swipeOutcome(-140)).toBe("read");
    expect(swipeOutcome(-71)).toBe("back");
    expect(swipeOutcome(90)).toBe("back");
  });
});
