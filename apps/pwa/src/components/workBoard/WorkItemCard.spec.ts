import { describe, it, expect } from "vitest";
import { ref } from "vue";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import en from "@i18n/en.json";
import WorkItemCard from "./WorkItemCard.vue";
import { WORK_BOARD_CONTEXT } from "./workBoardContext";
import type { WorkItem } from "../../types/workBoard";

function item(done_when: string | null): WorkItem {
  return {
    id: "item-1", key: "CORE-9", team_key: "CORE", number: 9, title: "Paste does not work", problem: null, change: null, done_when,
    status: "building", priority: 0, labels: [], links: [], branch: null, assignee: null, due_date: null, source: "manual",
    created_at: "2026-11-10T10:00:00Z", updated_at: "2026-11-10T10:00:00Z", status_changed_at: "2026-11-10T10:00:00Z", completed_at: null,
    git_state: null, git_sha: null, git_checked_at: null,
    verify_state: null, verify_checked_at: null, verify_run_url: null, verify_results: null, fix_item: null,
  };
}

function render(done_when: string | null) {
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({ components: vuetifyComponents });
  return mount(WorkItemCard, { props: { item: item(done_when) }, global: { plugins: [i18n, vuetify] } });
}

/** The card shows how much of "Done when" is ticked (CORE-195). */
describe("WorkItemCard done-when counter", () => {
  it("shows done of total", () => {
    const progress = render("- [x] One\n- [ ] Two").find("[data-testid='work-card-progress']");
    expect(progress.text()).toBe("1/2");
    expect(progress.attributes("aria-label")).toBe("Done when: 1 of 2");
    expect(progress.classes()).not.toContain("work-card__progress--complete");
  });

  it("marks a fully ticked list as complete", () => {
    expect(render("- [x] One").find("[data-testid='work-card-progress']").classes()).toContain("work-card__progress--complete");
  });

  it("shows nothing without task lines", () => {
    expect(render("Plain prose").find("[data-testid='work-card-progress']").exists()).toBe(false);
    expect(render(null).find("[data-testid='work-card-progress']").exists()).toBe(false);
  });
});

/** Labels, session badge, footer and density on a card (CORE-219). */
describe("WorkItemCard labels, session and footer (CORE-219)", () => {
  const NOW = Date.parse("2026-11-16T12:00:00Z");
  const DAY = 24 * 60;
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

  function card(overrides: Partial<WorkItem>, dense = false) {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({ components: vuetifyComponents });
    return mount(WorkItemCard, {
      props: { item: { ...item(null), status_changed_at: ago(10), ...overrides } },
      global: {
        plugins: [i18n, vuetify],
        provide: { [WORK_BOARD_CONTEXT as symbol]: { colors: ref({ api: "red" }), dense: ref(dense), now: ref(NOW) } },
      },
    });
  }
  const has = (wrapper: ReturnType<typeof card>, id: string) => wrapper.find(`[data-testid='${id}']`).exists();

  it("shows up to three labels in the catalog's colour, then +n, and never the session label", () => {
    const wrapper = card({ labels: ["session", "api", "billing", "frontend", "infra", "ux"] });
    const chips = wrapper.findAll("[data-testid^='work-card-label-']").map((c) => c.text());
    expect(chips).toEqual(["api", "billing", "frontend"]);
    expect(wrapper.get("[data-testid='work-card-labels-more']").text()).toBe("+2");
    expect(wrapper.get("[data-testid='work-card-label-api']").classes()).toContain("work-label--red");
  });

  it("asks the board to filter when a label is clicked", async () => {
    const wrapper = card({ labels: ["api"] });
    await wrapper.get("[data-testid='work-card-label-api']").trigger("click");
    expect(wrapper.emitted("label")).toEqual([["api"]]);
    expect(wrapper.emitted("open")).toBeUndefined();
  });

  it("marks a session ticket with a robot and a live dot only within 15 minutes of a session's touch", () => {
    expect(has(card({}), "work-card-session")).toBe(false);
    const quiet = card({ labels: ["session"], session_active_at: ago(16) });
    expect(has(quiet, "work-card-session")).toBe(true);
    expect(has(quiet, "work-card-live")).toBe(false);
    const live = card({ session_active_at: ago(14) });
    expect(has(live, "work-card-session")).toBe(true);
    expect(has(live, "work-card-live")).toBe(true);
  });

  it("shows the assignee's initials, the due date and the days in the column", () => {
    const wrapper = card({ assignee: "lukasz.ostrowski@neosleepcare.com", due_date: "2026-11-20", status_changed_at: ago(2 * DAY + 5) });
    expect(wrapper.get("[data-testid='work-card-assignee']").text()).toBe("LO");
    expect(wrapper.get("[data-testid='work-card-due']").classes()).not.toContain("work-card__due--overdue");
    expect(wrapper.get("[data-testid='work-card-days']").text()).toBe("2 d");
    expect(wrapper.get("[data-testid='work-card-days']").classes()).not.toContain("work-card__days--stale");
  });

  it("has no footer on a fresh card nobody owns", () => {
    expect(has(card({}), "work-card-footer")).toBe(false);
  });

  it("flags an overdue date and a card that waits too long, but not a closed one", () => {
    const days = (wrapper: ReturnType<typeof card>) => wrapper.get("[data-testid='work-card-days']").classes();
    const late = card({ due_date: "2026-11-10", status: "needs_review", status_changed_at: ago(4 * DAY) });
    expect(late.get("[data-testid='work-card-due']").classes()).toContain("work-card__due--overdue");
    expect(days(late)).toContain("work-card__days--stale");
    expect(days(card({ status: "building", status_changed_at: ago(7 * DAY) }))).not.toContain("work-card__days--stale");
    expect(days(card({ status: "building", status_changed_at: ago(8 * DAY) }))).toContain("work-card__days--stale");
    const done = card({ due_date: "2026-11-10", status: "done", status_changed_at: ago(30 * DAY) });
    expect(done.get("[data-testid='work-card-due']").classes()).not.toContain("work-card__due--overdue");
    expect(has(done, "work-card-days")).toBe(false);
  });

  it("names every link and shows the CI state", () => {
    const ci = (state?: "passed" | "failed") =>
      card({ links: [{ kind: "ci", url: "https://ci.test/1", ...(state ? { state } : {}) }] }).get("[data-testid='work-card-link-ci']");
    expect(ci().attributes("aria-label")).toBe("CI");
    expect(ci().classes()).not.toContain("work-card__link--passed");
    expect(ci("passed").attributes("aria-label")).toBe("CI passed");
    expect(ci("passed").classes()).toContain("work-card__link--passed");
    expect(ci("failed").attributes("aria-label")).toBe("CI failed");
    expect(ci("failed").classes()).toContain("work-card__link--failed");
  });

  it("keeps only the top rows and the links when compact", () => {
    const wrapper = card({ labels: ["api"], assignee: "a@b.c", links: [{ kind: "pr", url: "https://x.test/1" }] }, true);
    expect(wrapper.classes()).toContain("work-card--dense");
    expect(has(wrapper, "work-card-labels")).toBe(false);
    expect(has(wrapper, "work-card-footer")).toBe(false);
    expect(has(wrapper, "work-card-link-pr")).toBe(true);
  });

  it("puts a compact card's marks on one row: a dot per label, where the code is, on hold, the days, the links (r2 D5)", () => {
    const wrapper = card(
      {
        labels: ["session", "api", "ux", "hold"],
        status: "needs_review",
        git_state: "dev",
        status_changed_at: ago(2 * DAY + 5),
        links: [{ kind: "ci", url: "https://ci.test/1", state: "failed" }],
      },
      true,
    );
    const row = wrapper.get("[data-testid='work-card-compact']");
    const dots = row.findAll("[data-testid='work-card-dots'] [role='img']");
    expect(dots.map((dot) => dot.attributes("aria-label"))).toEqual(["api", "ux", "hold"]);
    expect(dots[0].classes()).toContain("work-label--red");
    expect(dots[0].text()).toBe("");
    expect(row.find("[data-testid='work-card-git']").exists()).toBe(true);
    expect(row.find("[data-testid='work-card-hold']").exists()).toBe(true);
    expect(row.get("[data-testid='work-card-days']").text()).toBe("2 d");
    expect(wrapper.get("[data-testid='work-card-link-ci']").classes()).toContain("work-card__link--failed");
    expect(wrapper.get(".work-card__open").find("[data-testid='work-card-git']").exists()).toBe(false);
  });

  it("has no marks row on a compact card with nothing to mark", () => {
    expect(has(card({}, true), "work-card-compact")).toBe(false);
  });
});

/** The card draws its priority instead of spelling it (CORE-225). */
describe("WorkItemCard priority mark (CORE-225)", () => {
  function renderPriority(priority: number) {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({ components: vuetifyComponents });
    return mount(WorkItemCard, { props: { item: { ...item(null), priority } }, global: { plugins: [i18n, vuetify] } });
  }

  it("names the mark, since no text stands next to it", () => {
    const mark = renderPriority(2).get("[data-testid='work-card-priority'] svg");
    expect(mark.attributes("role")).toBe("img");
    expect(mark.attributes("aria-label")).toBe("High");
    expect(mark.findAll("[data-lit='true']")).toHaveLength(3);
  });

  it("shows no mark without a priority", () => {
    expect(renderPriority(0).find("[data-testid='work-card-priority']").exists()).toBe(false);
  });

  it("gives only an urgent card the leading edge", () => {
    expect(renderPriority(1).classes()).toContain("work-card--urgent");
    expect(renderPriority(2).classes()).not.toContain("work-card--urgent");
  });
});

/** The card shows the post-landing test result (CORE-277). */
describe("WorkItemCard verify badge (CORE-277)", () => {
  function renderVerify(verify_state: WorkItem["verify_state"], dense = false) {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({ components: vuetifyComponents });
    return mount(WorkItemCard, {
      props: { item: { ...item(null), status: "needs_review", verify_state } },
      global: {
        plugins: [i18n, vuetify],
        provide: { [WORK_BOARD_CONTEXT as symbol]: { colors: ref({}), dense: ref(dense), now: ref(Date.parse("2026-11-16T12:00:00Z")) } },
      },
    });
  }
  const badge = (wrapper: ReturnType<typeof renderVerify>) => wrapper.find("[data-testid='work-card-verify']");

  it("shows no badge when the ticket was never verified", () => {
    expect(badge(renderVerify(null)).exists()).toBe(false);
  });

  it("labels a pass, marks a fail as an alert, and shows pending", () => {
    expect(badge(renderVerify("pass")).text()).toBe("Tests passed");
    expect(badge(renderVerify("fail")).text()).toBe("Tests failed");
    expect(badge(renderVerify("fail")).classes()).toContain("work-card__git--alert");
    expect(badge(renderVerify("pending")).text()).toBe("Tests queued");
  });

  it("also shows on a compact card", () => {
    expect(badge(renderVerify("fail", true)).exists()).toBe(true);
  });
});

describe("WorkItemCard AC map (CORE-329)", () => {
  function render(overrides: Partial<WorkItem>) {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({ components: vuetifyComponents });
    return mount(WorkItemCard, {
      props: { item: { ...item(null), ...overrides } },
      global: {
        plugins: [i18n, vuetify],
        provide: { [WORK_BOARD_CONTEXT as symbol]: { colors: ref({}), dense: ref(false), now: ref(Date.now()) } },
      },
    });
  }
  const test = (status: "pass" | "fail") => ({ name: "t", file: "a.spec.ts", status });

  it("@CORE-329 AC6 shows how many ACs have tests and marks a failing one as an alert", () => {
    const wrapper = render({
      ac_map: [
        { ac: "one", tests: [test("pass")] },
        { ac: "two", tests: [test("fail")] },
        { ac: "three", tests: [] },
      ],
    });
    const chip = wrapper.get("[data-testid='work-card-ac-map']");
    expect(chip.text()).toBe("AC tested 2/3");
    expect(chip.classes()).toContain("work-card__git--alert");
  });

  it("@CORE-329 AC6 flags ACs without tests and shows nothing for a ticket without a map", () => {
    const flagged = render({ ac_map: [{ ac: "one", tests: [] }], missing_tests: ["one"] });
    expect(flagged.get("[data-testid='work-card-missing-tests']").text()).toBe("1 AC without tests");
    const plain = render({});
    expect(plain.find("[data-testid='work-card-ac-map']").exists()).toBe(false);
    expect(plain.find("[data-testid='work-card-missing-tests']").exists()).toBe(false);
  });
});

/** Every mark and icon on a card explains itself, by hover and by keyboard focus. */
describe("WorkItemCard tooltips", () => {
  const NOW = Date.parse("2026-11-16T12:00:00Z");

  function full(dense: boolean) {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({ components: vuetifyComponents });
    const base = item("- [x] One\n- [ ] Two");
    return mount(WorkItemCard, {
      props: {
        item: {
          ...base,
          status: "needs_review", priority: 1, labels: ["session", "hold", "api", "billing", "frontend", "infra", "ux"], assignee: "Anna Nowak",
          due_date: "2026-11-10", status_changed_at: new Date(NOW - 3 * 24 * 3600_000).toISOString(), session_active_at: new Date(NOW - 60_000).toISOString(),
          git_state: "dev", verify_state: "pending", ac_map: [{ ac: "AC1", tests: [] }, { ac: "AC2", tests: [{ file: "a.spec.ts", name: "t", status: "pass" }] }],
          missing_tests: ["AC1"],
          links: [{ kind: "pr", url: "https://example.com/pr" }, { kind: "ci", url: "https://example.com/ci", state: "passed" }],
        } as WorkItem,
      },
      global: {
        plugins: [i18n, vuetify],
        provide: { [WORK_BOARD_CONTEXT as symbol]: { colors: ref({}), dense: ref(dense), now: ref(NOW) } },
      },
    });
  }

  const MARKS = [
    "work-card-priority", "work-card-progress", "work-card-labels-more", "work-card-assignee", "work-card-due", "work-card-days",
    "work-card-link-pr", "work-card-link-ci", "work-card-session", "work-card-git", "work-card-verify", "work-card-hold",
    "work-card-ac-map", "work-card-missing-tests", "work-card-no-artifact",
  ];
  const DENSE_MARKS = ["work-card-git", "work-card-verify", "work-card-hold", "work-card-no-artifact", "work-card-days"];

  it.each([
    [false, MARKS],
    [true, DENSE_MARKS],
  ])("@CORE-405 AC1 dense=%s: each mark has a tooltip with text, is focusable and has no native title", (dense, ids) => {
    const wrapper = full(dense);
    for (const id of ids) {
      const mark = wrapper.get(`[data-testid='${id}']`);
      const tip = mark.findComponent(vuetifyComponents.VTooltip);
      expect(tip.exists(), id).toBe(true);
      expect(String(tip.props("text")).length, id).toBeGreaterThan(1);
      expect(mark.attributes("title"), id).toBeUndefined();
    }
    expect(wrapper.findAll("[title]").map((e) => e.html().slice(0, 120)).join(" || ")).toBe("");
  });

  it("@CORE-405 AC1 the tooltip names the mark and its state", () => {
    const wrapper = full(false);
    const text = (id: string) => wrapper.get(`[data-testid='${id}']`).findComponent(vuetifyComponents.VTooltip).props("text");
    expect(text("work-card-git")).toBe("Git: On dev");
    expect(text("work-card-verify")).toBe("Verification: Tests queued");
    expect(text("work-card-ac-map")).toBe("Acceptance criteria with a test: 1 of 2");
    expect(text("work-card-labels-more")).toBe("More labels: frontend, infra, ux");
    expect(text("work-card-assignee")).toBe("Assigned to Anna Nowak");
  });
});

/** A card in Needs Review with an artifact shows a thumb-sized button to open it (CORE-597 P10). */
describe("WorkItemCard artifact button", () => {
  function mountWith(status: WorkItem["status"], links: WorkItem["links"]) {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({ components: vuetifyComponents });
    return mount(WorkItemCard, { props: { item: { ...item(null), status, links } }, global: { plugins: [i18n, vuetify] } });
  }

  it("@CORE-597 AC1 shows an Open artifact button for a Needs Review card with an artifact", () => {
    const button = mountWith("needs_review", [{ kind: "artifact", url: "https://claude.ai/artifact/x" }]).find("[data-testid='work-card-artifact-button']");
    expect(button.exists()).toBe(true);
    expect(button.text()).toBe("Open artifact");
    expect(button.attributes("href")).toBe("https://claude.ai/artifact/x");
  });

  it("@CORE-597 AC1 shows no button in other columns or without an artifact", () => {
    expect(mountWith("building", [{ kind: "artifact", url: "https://claude.ai/artifact/x" }]).find("[data-testid='work-card-artifact-button']").exists()).toBe(false);
    expect(mountWith("needs_review", []).find("[data-testid='work-card-artifact-button']").exists()).toBe(false);
  });
});
