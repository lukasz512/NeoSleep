import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { setActivePinia, createPinia } from "pinia";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import en from "@i18n/en.json";
import WorkItemDialog from "./WorkItemDialog.vue";
import { useNotifications } from "../../composables/useNotifications";
import type {
  WorkAttachment,
  WorkItem,
  WorkItemEvent,
  WorkTeam,
} from "../../types/workBoard";

/** Work item dialog, variant A (CORE-192): chips, sections on demand, paste/drop/pick attachments. */
const apiFetch = vi.fn();
vi.mock("../../composables/useApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

const TEAMS: WorkTeam[] = [
  { key: "CORE", name: "NeoCRM Core", kind: "platform" },
];
const ME = { email: "lukasz@neosleepcare.com", name: "Łukasz" };

function item(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: "item-1",
    key: "CORE-9",
    team_key: "CORE",
    number: 9,
    title: "Paste does not work",
    problem: "Nothing happens",
    change: null,
    done_when: null,
    status: "backlog",
    priority: 0,
    labels: [],
    links: [],
    branch: null,
    assignee: null,
    due_date: null,
    source: "manual",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
    status_changed_at: "2026-11-10T10:00:00Z",
    completed_at: null,
    git_state: null,
    git_sha: null,
    git_checked_at: null,
    verify_state: null,
    verify_checked_at: null,
    verify_run_url: null,
    verify_results: null,
    fix_item: null,
    before_after: null,
    ...overrides,
  };
}

function attachment(overrides: Partial<WorkAttachment> = {}): WorkAttachment {
  return {
    id: "att-1",
    item_id: "item-1",
    event_id: null,
    filename: "shot.png",
    mime_type: "image/png",
    size_bytes: 10,
    uploaded_by: ME.email,
    created_at: "2026-11-10T10:00:00Z",
    ...overrides,
  };
}

function ok(body: unknown, status = 200): Response {
  return { ok: true, status, json: async () => body } as Response;
}

interface Call {
  path: string;
  method: string;
  body: unknown;
}
const calls: Call[] = [];

function serve(
  current: WorkItem | null,
  extra: WorkAttachment[] = [],
  events: WorkItemEvent[] = [],
): void {
  let n = 0;
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ path, method, body: init?.body });
    if (path.endsWith("/people")) return ok({ items: [ME] });
    if (path.endsWith("/attachments") && method === "POST") {
      const data = init!.body as FormData;
      const f = data.get("file") as File;
      const comment = data.get("comment");
      return ok(
        {
          attachment: attachment({
            id: `new-${++n}`,
            filename: f.name,
            mime_type: f.type,
            event_id: comment ? String(comment) : null,
          }),
        },
        201,
      );
    }
    if (/\/attachments\/[^/]+$/.test(path))
      return ok({
        url: `https://signed.test/${path.split("/").pop()}`,
        expires_in: 600,
      });
    if (path.endsWith("/comments")) {
      return ok(
        {
          event: {
            id: "77",
            kind: "comment",
            from_status: null,
            to_status: null,
            body: "see",
            actor: ME.email,
            actor_kind: "human",
            created_at: "2026-11-10T11:00:00Z",
          },
        },
        201,
      );
    }
    if (path.endsWith("/items") && method === "POST")
      return ok(
        { item: item({ key: "CORE-10", ...JSON.parse(String(init!.body)) }) },
        201,
      );
    if (method === "PATCH")
      return ok({ item: { ...current!, ...JSON.parse(String(init!.body)) } });
    return ok({ item: current, events, attachments: extra });
  });
}

const wrappers: VueWrapper[] = [];
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount();
  apiFetch.mockReset();
  calls.length = 0;
});

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  // jsdom has no layout; the description editor (ProseMirror) measures the caret to scroll to it.
  const noRects = () =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList;
  for (const proto of [Range.prototype, Text.prototype] as {
    getClientRects?: () => DOMRectList;
    getBoundingClientRect?: () => DOMRect;
  }[]) {
    proto.getClientRects ??= noRects;
    proto.getBoundingClientRect ??= () => new DOMRect();
  }
});

async function render(props: {
  itemKey: string | null;
  creating: boolean;
  readOnly?: boolean;
}) {
  setActivePinia(createPinia());
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({
    components: vuetifyComponents,
    directives: vuetifyDirectives,
  });
  const wrapper = mount(WorkItemDialog, {
    props: { ...props, teams: TEAMS, defaultTeam: "CORE" },
    global: { plugins: [i18n, vuetify] },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  await flushPromises();
  return wrapper;
}

const q = (id: string) => document.querySelector(`[data-testid='${id}']`);

function png(name = "image.png"): File {
  return new File(["png"], name, { type: "image/png" });
}

async function paste(target: Element, files: File[]): Promise<void> {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: { files, items: [], types: [], getData: () => "" },
  });
  target.dispatchEvent(event);
  await flushPromises();
}

async function drop(target: Element, files: File[]): Promise<void> {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: { files, items: [], types: [], getData: () => "" },
  });
  target.dispatchEvent(event);
  await flushPromises();
}

const uploads = () =>
  calls.filter((c) => c.method === "POST" && c.path.endsWith("/attachments"));

describe("WorkItemDialog (CORE-192)", () => {
  it("shows the title, the chip row and adds Change / Done when with one click", async () => {
    serve(null);
    await render({ itemKey: null, creating: true });
    const chips = q("work-item-chips")!.textContent!;
    for (const text of ["CORE", "Backlog", "Unassigned", "No due date"])
      expect(chips).toContain(text);
    expect(q("work-item-title")).not.toBeNull();
    const section = () =>
      q("work-item-change")!.closest(".work-dialog__section") as HTMLElement;
    expect(section().style.display).toBe("none");
    (q("work-item-add-change") as HTMLButtonElement).click();
    await flushPromises();
    expect(section().style.display).not.toBe("none");
    expect(q("work-item-add-change")).toBeNull();
  });

  it("queues a pasted screenshot on a new item and uploads it right after Create", async () => {
    serve(null);
    const wrapper = await render({ itemKey: null, creating: true });
    await paste(q("work-item-title")!.querySelector("textarea")!, [png()]); // outside the description: to the strip
    expect(
      document.querySelectorAll("[data-testid='work-item-pending']"),
    ).toHaveLength(1);
    expect(uploads()).toHaveLength(0);

    const title = q("work-item-title")!.querySelector("textarea")!;
    title.value = "Paste is broken";
    title.dispatchEvent(new Event("input"));
    await flushPromises();
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();

    expect(uploads()).toHaveLength(1);
    expect(uploads()[0]!.path).toContain("/items/CORE-10/attachments");
    expect(((uploads()[0]!.body as FormData).get("file") as File).name).toMatch(
      /^screenshot-.*\.png$/,
    );
    expect(wrapper.emitted("saved")?.[0]?.[0]).toMatchObject({
      key: "CORE-10",
    });
  });

  it("uploads a dropped file on an existing item at once and shows its thumbnail", async () => {
    serve(item());
    await render({ itemKey: "CORE-9", creating: false });
    await drop(q("work-item-dialog")!, [png("bug.png")]);
    expect(uploads()).toHaveLength(1);
    const tiles = document.querySelectorAll(
      "[data-testid='work-item-attachment']",
    );
    expect(tiles).toHaveLength(1);
    expect(tiles[0]!.querySelector("img")?.getAttribute("src")).toBe(
      "https://signed.test/new-1",
    );
    expect(
      document.querySelectorAll("[data-testid='work-item-pending']"),
    ).toHaveLength(0);
  });

  it("refuses a file that is not an image or PDF without sending anything", async () => {
    serve(item());
    await render({ itemKey: "CORE-9", creating: false });
    await paste(q("work-item-dialog")!, [
      new File(["x"], "notes.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    ]);
    expect(q("work-item-rejected")?.textContent).toContain(
      "Only images and PDF",
    );
    expect(uploads()).toHaveLength(0);
  });

  it("offers a picker limited to images and PDFs", async () => {
    serve(null);
    await render({ itemKey: null, creating: true });
    const input = q("work-item-file") as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(input.accept).toBe("image/*,application/pdf");
  });

  it("ties a screenshot pasted into the comment box to that comment", async () => {
    serve(item());
    await render({ itemKey: "CORE-9", creating: false });
    const box = q("work-item-comment")!.querySelector("textarea")!;
    await paste(box, [png()]);
    expect(q("work-item-comment-pending")).not.toBeNull();
    expect(uploads()).toHaveLength(0);
    box.value = "see";
    box.dispatchEvent(new Event("input"));
    await flushPromises();
    (q("work-item-comment-send") as HTMLButtonElement).click();
    await flushPromises();
    expect(uploads()).toHaveLength(1);
    expect((uploads()[0]!.body as FormData).get("comment")).toBe("77");
    expect(q("work-item-comment-pending")).toBeNull();
  });

  it("deletes an uploaded attachment", async () => {
    serve(item(), [attachment()]);
    await render({ itemKey: "CORE-9", creating: false });
    const remove = document.querySelector(
      "[data-testid='work-item-attachment'] .work-dialog__file-remove",
    ) as HTMLButtonElement;
    remove.click();
    await flushPromises();
    expect(
      calls.some(
        (c) => c.method === "DELETE" && c.path.endsWith("/attachments/att-1"),
      ),
    ).toBe(true);
    expect(
      document.querySelectorAll("[data-testid='work-item-attachment']"),
    ).toHaveLength(0);
  });

  it("shows the Development chip only when the item has links or a branch", async () => {
    serve(item());
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-development")).toBeNull();
    for (const w of wrappers.splice(0)) w.unmount();

    serve(
      item({
        links: [{ kind: "pr", url: "https://github.com/x/pull/1" }],
        branch: "worktree-core-9",
      }),
    );
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-development")?.textContent).toContain(
      "Development · 2",
    );
  });

  it("saves an assignee picked from the chip menu", async () => {
    serve(item());
    await render({ itemKey: "CORE-9", creating: false });
    (q("work-item-assignee") as HTMLElement).click();
    await flushPromises();
    const option = Array.from(
      document.querySelectorAll(
        "[data-testid='work-item-assignee-menu'] .v-list-item",
      ),
    ).find((el) => el.textContent?.includes("Łukasz"));
    (option as HTMLElement).click();
    await flushPromises();
    expect(q("work-item-assignee")?.textContent).toContain("Łukasz");
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(JSON.parse(String(patch.body))).toEqual({ assignee: ME.email });
  });
});

describe("WorkItemDialog open/close (CORE-195)", () => {
  /** The item fetch never answers: what shows is only what the board row gave. */
  function serveSlow(): void {
    apiFetch.mockImplementation(async (path: string) => {
      if (path.endsWith("/people")) return ok({ items: [ME] });
      return new Promise<Response>(() => {});
    });
  }

  const titleValue = () =>
    (
      q("work-item-title")?.querySelector(
        "textarea",
      ) as HTMLTextAreaElement | null
    )?.value;

  async function renderWith(props: Record<string, unknown>) {
    setActivePinia(createPinia());
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
    const vuetify = createVuetify({
      components: vuetifyComponents,
      directives: vuetifyDirectives,
    });
    const wrapper = mount(WorkItemDialog, {
      props: {
        itemKey: null,
        creating: false,
        teams: TEAMS,
        defaultTeam: "CORE",
        ...props,
      },
      global: { plugins: [i18n, vuetify] },
      attachTo: document.body,
    });
    wrappers.push(wrapper);
    await flushPromises();
    return wrapper;
  }

  it("opens with the board row, no loader; only the history waits", async () => {
    serveSlow();
    await renderWith({ itemKey: "CORE-9", initialItem: item() });
    expect(document.querySelector(".app-loading-state")).toBeNull();
    expect(titleValue()).toBe("Paste does not work");
    expect(q("work-item-history-skeleton")).not.toBeNull();
  });

  it("keeps its content while it closes and resets only after the leave", async () => {
    serve(item());
    const wrapper = await renderWith({
      itemKey: "CORE-9",
      initialItem: item(),
    });
    expect(titleValue()).toBe("Paste does not work");
    await wrapper.setProps({ itemKey: null });
    await flushPromises();
    expect(titleValue()).toBe("Paste does not work");
    expect(
      document.querySelector(".pwa-form-dialog__card")?.textContent,
    ).toContain("CORE-9");

    wrapper.findComponent({ name: "AppFormDialog" }).vm.$emit("after-leave");
    await wrapper.setProps({ creating: true });
    await flushPromises();
    expect(titleValue()).toBe("");
  });

  it("keeps what was typed before the full item arrived", async () => {
    let answer: (r: Response) => void = () => {};
    apiFetch.mockImplementation(async (path: string) => {
      if (path.endsWith("/people")) return ok({ items: [ME] });
      return new Promise<Response>((resolve) => (answer = resolve));
    });
    await renderWith({ itemKey: "CORE-9", initialItem: item() });
    const title = q("work-item-title")!.querySelector("textarea")!;
    title.value = "Typed while loading";
    title.dispatchEvent(new Event("input"));
    await flushPromises();
    answer(ok({ item: item(), events: [], attachments: [] }));
    await flushPromises();
    expect(titleValue()).toBe("Typed while loading");
    expect(q("work-item-history-skeleton")).toBeNull();
  });
});

describe("WorkItemDialog Approved rule (CORE-234)", () => {
  async function pick(
    chip: "status" | "priority",
    text: string,
  ): Promise<void> {
    (q(`work-item-${chip}`) as HTMLElement).click();
    await flushPromises();
    const option = Array.from(
      document.querySelectorAll(
        `[data-testid='work-item-${chip}-menu'] .v-list-item`,
      ),
    ).find((el) => el.textContent?.includes(text));
    (option as HTMLElement).click();
    await flushPromises();
  }

  it("says what is missing and keeps Save off until the ticket may enter Approved", async () => {
    serve(item({ status: "backlog", priority: 0, done_when: "- It works" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-approved-blocker")).toBeNull();
    await pick("status", "Approved");
    expect(q("work-item-approved-blocker")?.textContent).toBe(
      "Approved takes a ticket only with a priority.",
    );
    expect(q("work-item-approved-blocker")?.getAttribute("role")).toBe("alert");
    expect((q("work-item-save") as HTMLButtonElement).disabled).toBe(true);
    await pick("priority", "High");
    expect(q("work-item-approved-blocker")).toBeNull();
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(
      JSON.parse(String(calls.find((c) => c.method === "PATCH")!.body)),
    ).toEqual({ status: "approved", priority: 2 });
  });

  it("asks for a Done when once the priority is there", async () => {
    serve(item({ status: "backlog", priority: 2, done_when: null }));
    await render({ itemKey: "CORE-9", creating: false });
    await pick("status", "Approved");
    expect(q("work-item-approved-blocker")?.textContent).toBe(
      "Approved takes a ticket only with a Done when.",
    );
  });

  it("leaves a ticket that is already in Approved alone", async () => {
    serve(item({ status: "approved", priority: 0, done_when: null }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-approved-blocker")).toBeNull();
  });
});

describe("WorkItemDialog git state and hold (CORE-221)", () => {
  it("shows where the code is and saves Hold as a label", async () => {
    serve(
      item({
        status: "needs_review",
        git_state: "prod",
        git_sha: "0123456789abcdef",
        labels: ["session"],
      }),
    );
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-git")?.textContent).toContain("On prod");
    expect(q("work-item-git")?.getAttribute("title")).toBe("Commit 0123456");
    expect(q("work-item-hold")?.textContent).toContain("Put on hold");
    (q("work-item-hold") as HTMLElement).click();
    await flushPromises();
    expect(q("work-item-hold")?.textContent).toContain("On hold");
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(
      JSON.parse(String(calls.find((c) => c.method === "PATCH")!.body)),
    ).toEqual({ labels: ["session", "hold"] });
  });

  it("takes a ticket off hold and keeps its other labels", async () => {
    serve(item({ status: "needs_review", labels: ["hold", "session"] }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-git")).toBeNull();
    (q("work-item-hold") as HTMLElement).click();
    await flushPromises();
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(
      JSON.parse(String(calls.find((c) => c.method === "PATCH")!.body)),
    ).toEqual({ labels: ["session"] });
  });

  it("offers no hold on a new item", async () => {
    serve(null);
    await render({ itemKey: null, creating: true });
    expect(q("work-item-hold")).toBeNull();
  });
});

describe("WorkItemDialog before/after (CORE-300)", () => {
  it("shows what changed, line by line, as the session wrote it", async () => {
    serve(
      item({
        status: "needs_review",
        before_after: "- Change: red → green\n- New: a void route",
      }),
    );
    await render({ itemKey: "CORE-9", creating: false });
    const rows = Array.from(
      document.querySelectorAll("[data-testid='work-item-before-after-row']"),
    );
    expect(rows.map((r) => r.textContent?.trim())).toEqual([
      "Change: red → green",
      "New: a void route",
    ]);
  });

  it("shows no section for a ticket without one", async () => {
    serve(item({ status: "needs_review" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-before-after")).toBeNull();
  });
});

describe("WorkItemDialog verification (CORE-277)", () => {
  const failed = () =>
    item({
      status: "needs_review",
      verify_state: "fail",
      verify_run_url: "https://ci.test/run/7",
      fix_item: "CORE-10",
      verify_results: [
        {
          ac: "Rejects a move without an artifact",
          test: "workBoard.spec",
          status: "pass",
        },
        { ac: "Shows the badge", test: "WorkItemCard.spec", status: "fail" },
      ],
    });

  it("shows the result, the AC to test rows, the run and the fix ticket", async () => {
    serve(failed());
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-verify")?.textContent).toContain("Tests failed");
    const rows = Array.from(
      document.querySelectorAll("[data-testid='work-item-verify-row']"),
    );
    expect(rows.map((r) => r.getAttribute("data-status"))).toEqual([
      "pass",
      "fail",
    ]);
    expect(rows[0].textContent).toContain("Rejects a move without an artifact");
    expect(rows[1].textContent).toContain("WorkItemCard.spec");
    expect(q("work-item-verify-run")?.getAttribute("href")).toBe(
      "https://ci.test/run/7",
    );
    expect(q("work-item-verify-fix")?.textContent).toContain("CORE-10");
  });

  it("queues the tests again and reports the updated ticket", async () => {
    serve(failed());
    const wrapper = await render({ itemKey: "CORE-9", creating: false });
    (q("work-item-verify-rerun") as HTMLElement).click();
    await flushPromises();
    expect(
      calls.some(
        (c) => c.method === "POST" && c.path.endsWith("/items/CORE-9/verify"),
      ),
    ).toBe(true);
    expect(wrapper.emitted("saved")).toBeTruthy();
  });

  it("offers no re-run while the tests are queued", async () => {
    serve(item({ status: "verifying", verify_state: "pending" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-verify")?.textContent).toContain("Tests queued");
    expect(q("work-item-verify-rerun")).toBeNull();
  });

  it("shows nothing for a ticket that was never verified", async () => {
    serve(item({ status: "needs_review" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-verify")).toBeNull();
    expect(q("work-item-verify-section")).toBeNull();
  });
});

describe("WorkItemDialog AC map (CORE-329)", () => {
  const mapped = () =>
    item({
      status: "needs_review",
      ac_map: [
        {
          ac: "Rejects a bad move",
          tests: [
            { name: "rejects", file: "workBoard.spec.ts", status: "pass" },
          ],
        },
        { ac: "Shows the chip", tests: [] },
      ],
      missing_tests: ["Shows the chip"],
    });

  it("@CORE-329 AC6 lists each AC with its tests and their status", async () => {
    serve(mapped());
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-ac-map")).not.toBeNull();
    const rows = Array.from(
      document.querySelectorAll("[data-testid='work-item-ac-row']"),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Rejects a bad move");
    const t = rows[0].querySelector("[data-testid='work-item-ac-test']");
    expect(t?.textContent).toContain("workBoard.spec.ts");
    expect(t?.getAttribute("data-status")).toBe("pass");
    expect(rows[1].textContent).toContain("No test yet");
  });

  it("@CORE-329 AC6 alerts about ACs with no test", async () => {
    serve(mapped());
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-missing-tests")?.textContent).toContain(
      "Shows the chip",
    );
  });

  it("@CORE-329 AC6 shows nothing for a ticket without a map", async () => {
    serve(item({ status: "needs_review" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-ac-map")).toBeNull();
    expect(q("work-item-missing-tests")).toBeNull();
  });
});

describe("WorkItemDialog Done-when checklist (CORE-195)", () => {
  const boxes = () =>
    Array.from(
      document.querySelectorAll(
        "[data-testid='work-item-check'] input[type='checkbox']",
      ),
    ) as HTMLInputElement[];

  it("shows Done when as checkboxes and saves a tick", async () => {
    serve(item({ done_when: "- [ ] Report delivered\n- [x] Legal written" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(boxes().map((b) => b.checked)).toEqual([false, true]);
    expect(q("work-item-checklist")?.textContent).toContain("Report delivered");
    boxes()[0]!.click();
    await flushPromises();
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(JSON.parse(String(patch.body))).toEqual({
      done_when: "- [x] Report delivered\n- [x] Legal written",
    });
  });

  it("edits the list as text and turns typed lines into tasks", async () => {
    serve(item({ done_when: "- [x] Legal written" }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-done_when")).toBeNull();
    (q("work-item-checklist-edit") as HTMLButtonElement).click();
    await flushPromises();
    const text = q("work-item-done_when")!.querySelector("textarea")!;
    text.value = "- [x] Legal written\nReport delivered";
    text.dispatchEvent(new Event("input"));
    text.dispatchEvent(new Event("blur"));
    await flushPromises();
    expect(q("work-item-done_when")).toBeNull();
    expect(boxes().map((b) => b.checked)).toEqual([true, false]);
  });
});

describe("WorkItemDialog inline images (CORE-195)", () => {
  const editor = () => q("work-item-problem")!.querySelector(".ProseMirror")!;
  const problemOf = (body: unknown) =>
    JSON.parse(String(body)).problem as string;

  it("shows the description's images inline and keeps them out of the attachment strip", async () => {
    serve(item({ problem: "Before\n![bug.png](attachment:att-1)\nAfter" }), [
      attachment(),
      attachment({
        id: "att-2",
        filename: "log.pdf",
        mime_type: "application/pdf",
      }),
    ]);
    await render({ itemKey: "CORE-9", creating: false });
    expect(editor().querySelector("img")?.getAttribute("src")).toBe(
      "https://signed.test/att-1",
    );
    expect(editor().textContent).toContain("Before");
    const tiles = Array.from(
      document.querySelectorAll("[data-testid='work-item-attachment']"),
    );
    expect(tiles.map((tile) => tile.textContent)).toEqual([
      expect.stringContaining("log.pdf"),
    ]);
  });

  it("puts a screenshot pasted into the description inline and saves it as markdown", async () => {
    serve(item({ problem: "Nothing happens" }));
    await render({ itemKey: "CORE-9", creating: false });
    await paste(editor(), [png("bug.png")]);
    expect(uploads()).toHaveLength(1);
    expect(editor().querySelector("img")?.getAttribute("src")).toBe(
      "https://signed.test/new-1",
    );
    expect(
      document.querySelectorAll("[data-testid='work-item-attachment']"),
    ).toHaveLength(0);
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(problemOf(calls.find((c) => c.method === "PATCH")!.body)).toContain(
      "![bug.png](attachment:new-1)",
    );
  });

  it("on a new item, shows the pasted screenshot at once and links it after Create", async () => {
    serve(null);
    await render({ itemKey: null, creating: true });
    const title = q("work-item-title")!.querySelector("textarea")!;
    title.value = "Inline";
    title.dispatchEvent(new Event("input"));
    await paste(editor(), [png("bug.png")]);
    expect(editor().querySelector("img")?.getAttribute("src")).toBe(
      "blob:preview",
    );
    expect(uploads()).toHaveLength(0);
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    const create = calls.find(
      (c) => c.method === "POST" && c.path.endsWith("/items"),
    )!;
    expect(problemOf(create.body)).toMatch(/attachment:pending-\d+/);
    expect(uploads()).toHaveLength(1);
    expect(problemOf(calls.find((c) => c.method === "PATCH")!.body)).toBe(
      "![bug.png](attachment:new-1)",
    );
  });
});

describe("WorkItemDialog image size and preview (CORE-202)", () => {
  const editor = () => q("work-item-problem")!.querySelector(".ProseMirror")!;
  const problemOf = (body: unknown) =>
    JSON.parse(String(body)).problem as string;
  const sizeButton = (size: string) =>
    editor().querySelector(
      `[data-testid='work-image-size-${size}']`,
    ) as HTMLButtonElement;

  it("switches an inline image between S / M / L / full and saves the size in the description", async () => {
    serve(item({ problem: "Before\n![bug.png](attachment:att-1)" }), [
      attachment(),
    ]);
    await render({ itemKey: "CORE-9", creating: false });
    expect(
      editor()
        .querySelector("[data-testid='work-image']")!
        .getAttribute("data-size"),
    ).toBe("full");
    expect(sizeButton("full").getAttribute("aria-pressed")).toBe("true");

    sizeButton("s").click();
    await flushPromises();
    expect(
      editor()
        .querySelector("[data-testid='work-image']")!
        .getAttribute("data-size"),
    ).toBe("s");
    expect(sizeButton("s").getAttribute("aria-pressed")).toBe("true");
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(problemOf(calls.find((c) => c.method === "PATCH")!.body)).toBe(
      'Before\n![bug.png](attachment:att-1 "s")',
    );
  });

  it("opens an inline image full screen", async () => {
    serve(item({ problem: '![bug.png](attachment:att-1 "m")' }), [
      attachment(),
    ]);
    await render({ itemKey: "CORE-9", creating: false });
    (
      editor().querySelector(
        "[data-testid='work-image-expand']",
      ) as HTMLButtonElement
    ).click();
    await flushPromises();
    expect(
      q("work-image-preview")!.querySelector("img")?.getAttribute("src"),
    ).toBe("https://signed.test/att-1");
  });

  it("previews attached images in place; a PDF still opens in a tab", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    serve(item(), [
      attachment({
        id: "att-2",
        filename: "log.pdf",
        mime_type: "application/pdf",
      }),
      attachment({ id: "att-3" }),
    ]);
    await render({ itemKey: "CORE-9", creating: false });
    const tiles = Array.from(
      document.querySelectorAll(
        "[data-testid='work-item-attachment'] .work-dialog__thumb",
      ),
    ) as HTMLButtonElement[];
    tiles[1]!.click();
    await flushPromises();
    expect(open).not.toHaveBeenCalled();
    expect(
      q("work-image-preview")!.querySelector("img")?.getAttribute("src"),
    ).toBe("https://signed.test/att-3");
    tiles[0]!.click();
    await flushPromises();
    expect(open).toHaveBeenCalledTimes(1);
    open.mockRestore();
  });
});

/** Labels in the dialog's chip row (CORE-219): pick from the catalog, create by typing, remove. */
describe("WorkItemDialog labels (CORE-219)", () => {
  const CATALOG = [
    {
      id: "l-api",
      name: "api",
      color: "blue" as const,
      created_at: "2026-11-10T10:00:00Z",
    },
    {
      id: "l-frontend",
      name: "Frontend",
      color: "green" as const,
      created_at: "2026-11-10T10:00:00Z",
    },
  ];
  const patches = () =>
    calls
      .filter((c) => c.method === "PATCH")
      .map((c) => JSON.parse(String(c.body)) as { labels?: string[] });

  async function open(labels: string[]) {
    serve(item({ labels }));
    const wrapper = await render({ itemKey: "CORE-9", creating: false });
    await wrapper.setProps({ labels: CATALOG });
    return wrapper;
  }

  async function openMenu(): Promise<HTMLInputElement> {
    (q("work-item-label-add") as HTMLElement).click();
    await flushPromises();
    return q("work-item-label-input")!.querySelector("input")!;
  }

  async function type(input: HTMLInputElement, value: string): Promise<void> {
    input.value = value;
    input.dispatchEvent(new Event("input"));
    await flushPromises();
  }

  async function save(): Promise<void> {
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
  }

  it("adds a catalog label and keeps the technical session label on save", async () => {
    await open(["session", "api"]);
    expect(q("work-item-labels")!.textContent).toContain("api");
    expect(q("work-item-labels")!.textContent).not.toContain("session");
    await openMenu();
    expect(q("work-item-label-option-api")).toBeNull(); // already on the item
    (q("work-item-label-option-Frontend") as HTMLElement).click();
    await flushPromises();
    await save();
    expect(patches()).toEqual([{ labels: ["session", "api", "Frontend"] }]);
  });

  it("creates a label by typing a new name, and takes the catalog's spelling for a known one", async () => {
    await open([]);
    const input = await openMenu();
    await type(input, "billing");
    expect(q("work-item-label-create")!.textContent).toContain("billing");
    (q("work-item-label-create") as HTMLElement).click();
    await flushPromises();
    await type(input, "frontend");
    expect(q("work-item-label-create")).toBeNull();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();
    await save();
    expect(patches()).toEqual([{ labels: ["billing", "Frontend"] }]);
  });

  it("never offers to create the reserved session label", async () => {
    await open([]);
    const input = await openMenu();
    await type(input, "Session");
    expect(q("work-item-label-create")).toBeNull();
  });

  it("removes a label", async () => {
    await open(["api", "Frontend"]);
    (q("work-item-label-remove-api") as HTMLButtonElement).click();
    await flushPromises();
    await save();
    expect(patches()).toEqual([{ labels: ["Frontend"] }]);
  });

  it("stops at ten labels", async () => {
    await open(Array.from({ length: 10 }, (_, i) => `label-${i}`));
    expect(
      q("work-item-label-add")!.classList.contains("v-chip--disabled"),
    ).toBe(true);
  });

  it("sends labels with a new item", async () => {
    serve(null);
    const wrapper = await render({ itemKey: null, creating: true });
    await wrapper.setProps({ labels: CATALOG });
    const title = q("work-item-title")!.querySelector("textarea")!;
    title.value = "Labelled";
    title.dispatchEvent(new Event("input"));
    await openMenu();
    (q("work-item-label-option-api") as HTMLElement).click();
    await flushPromises();
    await save();
    const created = calls.find(
      (c) => c.method === "POST" && c.path.endsWith("/items"),
    )!;
    expect(
      (JSON.parse(String(created.body)) as { labels?: string[] }).labels,
    ).toEqual(["api"]);
  });
});

/** Status and priority read at a glance (CORE-225). */
describe("WorkItemDialog status and priority marks (CORE-225)", () => {
  it("draws the current status and priority on their chips", async () => {
    serve(item({ status: "building", priority: 2 }));
    await render({ itemKey: "CORE-9", creating: false });
    expect(
      q("work-item-status")!.querySelector("svg[data-status='building']"),
    ).not.toBeNull();
    expect(
      q("work-item-priority")!.querySelectorAll("[data-lit='true']"),
    ).toHaveLength(3);
    // The text next to the mark names it; the mark itself stays out of the accessibility tree.
    expect(
      q("work-item-status")!.querySelector("svg")!.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("groups the status menu by stage, in board order, with a glyph on every status", async () => {
    serve(item({ status: "building" }));
    await render({ itemKey: "CORE-9", creating: false });
    (q("work-item-status") as HTMLElement).click();
    await flushPromises();
    const menu = q("work-item-status-menu")!;
    const groups = Array.from(
      menu.querySelectorAll("[data-testid='work-item-menu-group']"),
    ).map((el) => el.textContent?.trim());
    expect(groups).toEqual(["Intake", "Specification", "Delivery", "Closed"]);
    const glyphs = Array.from(
      menu.querySelectorAll(".v-list-item svg[data-status]"),
    ).map((el) => el.getAttribute("data-status"));
    expect(glyphs).toEqual([
      "triage",
      "backlog",
      "to_spec",
      "spec_ready",
      "approved",
      "building",
      "needs_review",
      "verifying",
      "done",
      "canceled",
    ]);
    expect(menu.querySelector(".v-list-item--active")!.textContent).toContain(
      "Building",
    );
  });

  it("draws a mark on every priority in its menu and saves the picked one", async () => {
    serve(item({ priority: 0 }));
    await render({ itemKey: "CORE-9", creating: false });
    (q("work-item-priority") as HTMLElement).click();
    await flushPromises();
    const options = Array.from(
      document.querySelectorAll(
        "[data-testid='work-item-priority-menu'] .v-list-item",
      ),
    );
    expect(options.every((el) => el.querySelector("svg[data-priority]"))).toBe(
      true,
    );
    (
      options.find((el) => el.textContent?.includes("Urgent")) as HTMLElement
    ).click();
    await flushPromises();
    expect(
      q("work-item-priority")!.querySelector("svg[data-priority='1']"),
    ).not.toBeNull();
    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(
      JSON.parse(String(calls.find((c) => c.method === "PATCH")!.body)),
    ).toEqual({ priority: 1 });
  });

  it("draws both statuses of a move in the history", async () => {
    const base = {
      body: null,
      actor: ME.email,
      actor_kind: "human" as const,
      created_at: "2026-11-10T11:00:00Z",
    };
    serve(
      item(),
      [],
      [
        {
          id: "1",
          kind: "created",
          from_status: null,
          to_status: "backlog",
          ...base,
        },
        {
          id: "2",
          kind: "status",
          from_status: "backlog",
          to_status: "building",
          ...base,
        },
      ],
    );
    await render({ itemKey: "CORE-9", creating: false });
    const lines = Array.from(q("work-item-events")!.querySelectorAll("li"));
    const drawn = lines.map((li) =>
      Array.from(li.querySelectorAll("svg[data-status]")).map((el) =>
        el.getAttribute("data-status"),
      ),
    );
    expect(drawn).toEqual(
      expect.arrayContaining([["backlog"], ["backlog", "building"]]),
    );
    expect(q("work-item-events")!.textContent).toContain("Created in");
    expect(q("work-item-events")!.textContent).toContain("→");
  });
});

/** CORE-586: a write that did not happen is said on screen, never swallowed. */
describe("WorkItemDialog write feedback (CORE-586)", () => {
  const FROZEN = "The work board is frozen on this server; it moved to prod.";

  function refuse(
    status: number,
    body: { error: string; code?: string },
    when: (path: string, method: string) => boolean,
  ): void {
    const answer = apiFetch.getMockImplementation()!;
    apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (when(path, init?.method ?? "GET"))
        return new Response(JSON.stringify(body), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      return answer(path, init);
    });
  }

  async function type(id: string, value: string): Promise<HTMLTextAreaElement> {
    const box = q(id)!.querySelector("textarea")!;
    box.value = value;
    box.dispatchEvent(new Event("input"));
    await flushPromises();
    return box;
  }

  async function click(id: string): Promise<void> {
    (q(id) as HTMLButtonElement).click();
    await flushPromises();
  }

  const failure = () => q("work-item-save-failure")?.textContent ?? "";
  const toasts = () => useNotifications().notifications.value;

  afterEach(() => {
    useNotifications().notifications.value = [];
  });

  it("@CORE-586 AC1 a failed create shows the reason and keeps the typed title", async () => {
    serve(null);
    refuse(
      400,
      { error: "Unknown team CORE" },
      (path, method) => method === "POST" && path.endsWith("/items"),
    );
    const wrapper = await render({ itemKey: null, creating: true });
    const title = await type("work-item-title", "Toast hides the button");
    await click("work-item-save");

    expect(failure()).toContain("Unknown team CORE");
    expect(title.value).toBe("Toast hides the button");
    expect(wrapper.emitted("saved")).toBeUndefined();
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it("@CORE-586 AC1 a 503 from a read-only board is named as read-only", async () => {
    serve(null);
    refuse(
      503,
      { error: FROZEN, code: "WORK_BOARD_READ_ONLY" },
      (_path, method) => method === "POST",
    );
    await render({ itemKey: null, creating: true });
    await type("work-item-title", "From the phone");
    await click("work-item-save");

    expect(failure()).toContain(en["workBoard.readOnly.title"]);
  });

  it("@CORE-586 AC1 a failed edit and a failed comment say so and keep the text", async () => {
    serve(item());
    refuse(500, { error: "boom" }, (_path, method) => method !== "GET");
    await render({ itemKey: "CORE-9", creating: false });
    const title = await type("work-item-title", "Paste still does not work");
    await click("work-item-save");
    expect(failure()).toContain("Changes were not saved");
    expect(title.value).toBe("Paste still does not work");

    const comment = await type("work-item-comment", "Seen again");
    await click("work-item-comment-send");
    expect(failure()).toContain("The comment was not sent");
    expect(comment.value).toBe("Seen again");
  });

  it("@CORE-586 AC1 a failed attachment upload says so and keeps the file", async () => {
    serve(item());
    refuse(
      500,
      { error: "boom" },
      (path, method) => method === "POST" && path.endsWith("/attachments"),
    );
    await render({ itemKey: "CORE-9", creating: false });
    await drop(q("work-item-dialog")!, [png("bug.png")]);
    expect(failure()).toContain("The file was not uploaded");
    expect(
      document.querySelectorAll("[data-testid='work-item-pending']"),
    ).toHaveLength(1);
  });

  it("@CORE-586 AC2 a read-only board says so on open, links the live board and blocks Create", async () => {
    serve(null);
    await render({ itemKey: null, creating: true, readOnly: true });
    const notice = q("work-board-read-only")!;
    expect(notice.textContent).toContain(en["workBoard.readOnly.title"]);
    expect(notice.querySelector("a")?.getAttribute("href")).toBe(
      "https://pwa.neosleepcare.com/platform/board",
    );
    await type("work-item-title", "x");
    expect((q("work-item-save") as HTMLButtonElement).disabled).toBe(true);
  });

  it("@CORE-586 AC3 confirms the new ticket with its key", async () => {
    serve(null);
    await render({ itemKey: null, creating: true });
    await type("work-item-title", "From the phone");
    await click("work-item-save");
    expect(toasts().map((n) => [n.type, n.message])).toEqual([
      ["success", "Created CORE-10."],
    ]);
  });

  it("@CORE-586 AC3 a created ticket whose file failed is still reported as created, once", async () => {
    serve(null);
    refuse(
      500,
      { error: "boom" },
      (path, method) => method === "POST" && path.endsWith("/attachments"),
    );
    const wrapper = await render({ itemKey: null, creating: true });
    await paste(q("work-item-title")!.querySelector("textarea")!, [png()]);
    await type("work-item-title", "From the phone");
    await click("work-item-save");

    expect(wrapper.emitted("saved")?.[0]?.[0]).toMatchObject({
      key: "CORE-10",
    });
    expect(toasts().map((n) => n.type)).toEqual(["warning"]);
    expect(toasts()[0]!.message).toContain("CORE-10");
    expect(
      calls.filter((c) => c.method === "POST" && c.path.endsWith("/items")),
    ).toHaveLength(1);
  });
});

/** CORE-588: one dictated note, the AI drafts the ticket, the admin reviews and creates. */
describe("WorkItemDialog dictation draft (CORE-588)", () => {
  const NOTE =
    "the qr sheet will not close on my phone and I want to swipe it down";
  const DRAFT = {
    title: "Patient QR sheet will not close",
    problem: `The sheet stays open.\n\n> Original note: ${NOTE}`,
    change: "Close the sheet on swipe.",
    done_when: "- Swiping down closes it",
  };

  function draftAnswers(answer: () => Response): void {
    const next = apiFetch.getMockImplementation()!;
    apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.endsWith("/draft") && init?.method === "POST") {
        calls.push({ path, method: "POST", body: init.body });
        return answer();
      }
      return next(path, init);
    });
  }

  async function dictate(): Promise<void> {
    const box = q("work-item-note")!.querySelector("textarea")!;
    box.value = NOTE;
    box.dispatchEvent(new Event("input"));
    await flushPromises();
    (q("work-item-draft") as HTMLButtonElement).click();
    await flushPromises();
  }

  const created = () =>
    JSON.parse(
      String(
        calls.find((c) => c.method === "POST" && c.path.endsWith("/items"))!
          .body,
      ),
    );

  it("@CORE-588 AC1 the draft fills title, problem, change and done when and keeps the original note", async () => {
    serve(null);
    draftAnswers(() => ok(DRAFT));
    await render({ itemKey: null, creating: true });
    await dictate();

    expect(
      JSON.parse(String(calls.find((c) => c.path.endsWith("/draft"))!.body)),
    ).toEqual({ note: NOTE });
    expect(q("work-item-title")!.querySelector("textarea")!.value).toBe(
      DRAFT.title,
    );
    expect(q("work-item-draft-failure")).toBeNull();

    await (async () => {
      (q("work-item-save") as HTMLButtonElement).click();
      await flushPromises();
    })();
    expect(created()).toMatchObject({
      title: DRAFT.title,
      change: DRAFT.change,
      done_when: DRAFT.done_when,
    });
    expect(created().problem).toContain(NOTE);
  });

  it("@CORE-588 AC2 when the AI is unavailable the raw note lands in Problem, the reason shows, and Create still works", async () => {
    serve(null);
    draftAnswers(
      () =>
        new Response(
          JSON.stringify({
            error: "The AI draft is unavailable",
            code: "AI_UNAVAILABLE",
          }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
    );
    const wrapper = await render({ itemKey: null, creating: true });
    await dictate();

    expect(q("work-item-draft-failure")!.textContent).toContain(
      en["workBoard.draft.failed"].split("{")[0]!.trim(),
    );
    expect(q("work-item-title")!.querySelector("textarea")!.value).toBe(
      NOTE.slice(0, 80),
    );

    (q("work-item-save") as HTMLButtonElement).click();
    await flushPromises();
    expect(created().problem).toBe(NOTE);
    expect(wrapper.emitted("saved")?.[0]?.[0]).toMatchObject({
      key: "CORE-10",
    });
  });

  it("@CORE-588 AC4 the draft box is only on a new item", async () => {
    serve(item());
    await render({ itemKey: "CORE-9", creating: false });
    expect(q("work-item-note")).toBeNull();
  });
});
