import { describe, it, expect, afterEach, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import AppNotifications from "./AppNotifications.vue";
import { retryAction, useNotifications } from "../composables/useNotifications";

const mountedWrappers: VueWrapper[] = [];

function drainNotifications() {
  const { notifications, dismiss } = useNotifications();
  for (const n of [...notifications.value]) dismiss(n.id);
}

afterEach(() => {
  for (const w of mountedWrappers.splice(0)) w.unmount();
  document.body.innerHTML = "";
  drainNotifications();
  vi.useRealTimers();
});

function mountNotifications() {
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const el = document.createElement("div");
  document.body.appendChild(el);
  const wrapper = mount(AppNotifications, { attachTo: el, global: { plugins: [i18n] } });
  mountedWrappers.push(wrapper);
  return wrapper;
}

describe("AppNotifications", () => {
  it("renders a toast per notification, close button dismisses only that one", async () => {
    mountNotifications();
    const { show } = useNotifications();
    show("First", "info");
    show("Second", "success");
    await vi.waitFor(() => {
      expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(2);
    });

    const toasts = document.body.querySelectorAll(".notif-toast");
    toasts[0].querySelector<HTMLButtonElement>(".notif-toast__close")!.click();

    await vi.waitFor(() => {
      const remaining = document.body.querySelectorAll(".notif-toast");
      expect(remaining).toHaveLength(1);
      expect(remaining[0].textContent).toContain("Second");
    });
  });

  it("shows multiple notifications stacked at once, not just the latest", async () => {
    mountNotifications();
    const { show } = useNotifications();
    show("One", "info");
    show("Two", "warning");
    show("Three", "error");

    await vi.waitFor(() => {
      expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(3);
    });
  });

  it("displays a type-appropriate icon and message text", async () => {
    mountNotifications();
    const { show } = useNotifications();
    show("Something failed", "error");

    await vi.waitFor(() => {
      const toast = document.body.querySelector(".notif-toast--error");
      expect(toast).not.toBeNull();
      expect(toast!.textContent).toContain("Something failed");
      expect(toast!.querySelector(".notif-toast__icon")).not.toBeNull();
    });
  });

  it("uses role=\"alert\" for error/warning toasts (assertive) and role=\"status\" for info/success (polite)", async () => {
    mountNotifications();
    const { show } = useNotifications();
    show("Something failed", "error");
    show("Careful", "warning");
    show("FYI", "info");
    show("Saved", "success");

    await vi.waitFor(() => {
      expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(4);
    });

    expect(document.body.querySelector(".notif-toast--error")!.getAttribute("role")).toBe("alert");
    expect(document.body.querySelector(".notif-toast--warning")!.getAttribute("role")).toBe("alert");
    expect(document.body.querySelector(".notif-toast--info")!.getAttribute("role")).toBe("status");
    expect(document.body.querySelector(".notif-toast--success")!.getAttribute("role")).toBe("status");
  });

  it("auto-dismisses a toast after 8 seconds", async () => {
    vi.useFakeTimers();
    mountNotifications();
    const { show } = useNotifications();
    show("Autosave complete", "success");
    await vi.advanceTimersByTimeAsync(10);
    expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(8000);
    expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(0);
  });

  it("record context: draws the given entity icon on the tile, a status-coloured icon, and the record line", async () => {
    mountNotifications();
    const { show } = useNotifications();
    show("Note added", "success", undefined, { icon: "pencil", context: "Anna Nowak" });

    await vi.waitFor(() => {
      const toast = document.body.querySelector(".notif-toast--success")!;
      expect(toast.querySelector(".notif-toast__tile .notif-toast__icon")).not.toBeNull();
      expect(toast.querySelector(".notif-toast__context")!.textContent).toBe("Anna Nowak");
    });
  });

  // Colour must not be the only thing that tells a failure from a success (CORE-548).
  it.each(["error", "warning"] as const)("@CORE-548 AC1 %s keeps its status icon even when the caller passes one", async (type) => {
    mountNotifications();
    const { show } = useNotifications();
    show("Plain", type);
    show("About a note", type, undefined, { icon: "pencil" });

    await vi.waitFor(() => {
      const [plain, withIcon] = [...document.body.querySelectorAll(".notif-toast__icon")].slice(-2);
      expect(withIcon!.innerHTML).toBe(plain!.innerHTML);
    });
  });

  it("without an icon every type still gets one (generic per type), and no record line", async () => {
    mountNotifications();
    const { show } = useNotifications();
    show("Plain", "warning");

    await vi.waitFor(() => {
      const toast = document.body.querySelector(".notif-toast--warning")!;
      expect(toast.querySelector(".notif-toast__icon")).not.toBeNull();
      expect(toast.querySelector(".notif-toast__context")).toBeNull();
      expect(toast.querySelector(".notif-toast__action")).toBeNull();
    });
  });

  it("action button: labelled from i18n, dismisses the toast and runs the action once", async () => {
    mountNotifications();
    const { show } = useNotifications();
    const run = vi.fn();
    show("Couldn't load documents", "error", undefined, { icon: "file", action: retryAction(run) });

    const button = await vi.waitFor(() => {
      const b = document.body.querySelector<HTMLButtonElement>(".notif-toast__action");
      expect(b).not.toBeNull();
      return b!;
    });
    expect(button.textContent?.trim()).toBe("Retry");
    button.click();

    expect(run).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(0);
    });
  });

  it("a toast with an action stays 12 s instead of 8 s, so there is time to reach the button", async () => {
    vi.useFakeTimers();
    mountNotifications();
    const { show } = useNotifications();
    show("Couldn't load documents", "error", undefined, { action: retryAction(() => {}) });
    await vi.advanceTimersByTimeAsync(8_500);
    expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(1);
    expect(document.body.querySelector<HTMLElement>(".notif-toast__ring-progress")!.style.animationDuration).toBe("12000ms");

    await vi.advanceTimersByTimeAsync(4_000);
    expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(0);
  });

  it("countdown toast: shows the seconds left, ticks down, and does not auto-dismiss", async () => {
    vi.useFakeTimers();
    mountNotifications();
    const { show } = useNotifications();
    show("", "info", "app.update.reloading", { countdownMs: 5_000 });
    await vi.advanceTimersByTimeAsync(10);
    const text = () => document.body.querySelector(".notif-toast__msg")!.textContent;
    expect(text()).toContain("reloading in 5 s");
    expect(document.body.querySelector<HTMLElement>(".notif-toast__ring-progress")!.style.animationDuration).toBe("5000ms");

    await vi.advanceTimersByTimeAsync(2_000);
    expect(text()).toContain("reloading in 3 s");

    await vi.advanceTimersByTimeAsync(10_000);
    expect(document.body.querySelectorAll(".notif-toast")).toHaveLength(1);
    expect(text()).toContain("reloading in 0 s");
  });
});

describe("AppNotifications halo (CORE-548)", () => {
  const toast = () => document.body.querySelector<HTMLElement>(".notif-toast")!;

  it("@CORE-548 AC1 draws the lifetime as a ring and a glow, with no bottom bar", async () => {
    mountNotifications();
    useNotifications().show("Saved", "success");
    await vi.waitFor(() => expect(toast()).not.toBeNull());
    const ring = toast().querySelector<SVGCircleElement>(".notif-toast__ring-progress")!;
    expect(ring.style.animationDuration).toBe("8000ms");
    expect(toast().querySelector<HTMLElement>(".notif-toast__glow")!.style.animationDuration).toBe("8000ms");
    expect(toast().querySelector(".notif-toast__bar")).toBeNull();
  });

  it.each([
    ["mouse", "pointerenter", "pointerleave"],
    ["keyboard", "focusin", "focusout"],
    ["finger", "pointerdown", "pointerup"],
  ])("@CORE-548 AC2 %s holds the time and releasing resumes what was left", async (who, hold, release) => {
    vi.useFakeTimers();
    const wrapper = mountNotifications();
    useNotifications().show("Saved", "success");
    await wrapper.vm.$nextTick();
    const fire = (type: string) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { pointerType: who === "finger" ? "touch" : "mouse" });
      toast().dispatchEvent(event);
    };
    vi.advanceTimersByTime(5000);
    fire(hold);
    await wrapper.vm.$nextTick();
    expect(toast().classList).toContain("notif-toast--paused");
    vi.advanceTimersByTime(60_000);
    expect(useNotifications().notifications.value).toHaveLength(1);
    fire(release);
    vi.advanceTimersByTime(2999);
    expect(useNotifications().notifications.value).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(useNotifications().notifications.value).toHaveLength(0);
  });
});

describe("swipe to dismiss", () => {
  const width = window.innerWidth;
  afterEach(() => {
    window.innerWidth = width;
  });

  type Point = { x?: number; y?: number; t?: number };

  function pointer(target: EventTarget, type: string, { x = 200, y = 200, t = 0 }: Point, pointerType = "touch") {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      pointerType: { value: pointerType },
      timeStamp: { value: t },
    });
    target.dispatchEvent(event);
  }

  /** A slow drag (1 s), so only the distance can dismiss, not the flick speed. */
  function swipe(el: Element, from: Point, to: Point, pointerType = "touch") {
    pointer(el, "pointerdown", { ...from, t: 0 }, pointerType);
    pointer(el, "pointermove", { ...to, t: 1000 }, pointerType);
    pointer(el, "pointerup", { ...to, t: 1000 }, pointerType);
  }

  async function toastAt(innerWidth: number) {
    window.innerWidth = innerWidth;
    mountNotifications();
    await vi.waitFor(() => expect(document.body.querySelector(".notif-hub")).not.toBeNull());
    if (innerWidth < 768) await vi.waitFor(() => expect(document.body.querySelector(".notif-hub--mobile")).not.toBeNull());
    useNotifications().show("Saved", "success");
    await vi.waitFor(() => expect(document.body.querySelector(".notif-toast")).not.toBeNull());
    return document.body.querySelector<HTMLElement>(".notif-toast")!;
  }
  const phoneToast = () => toastAt(390);
  const left = () => useNotifications().notifications.value.length;

  it("@CORE-541 AC6 a phone toast sits at the top, so a swipe up dismisses it", async () => {
    swipe(await phoneToast(), { y: 200 }, { y: 120 });
    expect(left()).toBe(0);
  });

  it("@CORE-541 AC6 on a wide touch screen the toast sits at the bottom, so a swipe down dismisses it", async () => {
    swipe(await toastAt(1366), { y: 120 }, { y: 200 });
    expect(left()).toBe(0);
  });

  it("@CORE-541 AC6 a swipe down on a phone toast keeps it", async () => {
    swipe(await phoneToast(), { y: 120 }, { y: 200 });
    expect(left()).toBe(1);
  });

  it("@CORE-541 AC8 a sideways swipe dismisses a phone toast, to either side", async () => {
    swipe(await phoneToast(), { x: 200 }, { x: 90 });
    expect(left()).toBe(0);
    useNotifications().show("Again", "info");
    await vi.waitFor(() => expect(document.body.querySelector(".notif-toast")).not.toBeNull());
    const all = document.body.querySelectorAll(".notif-toast");
    swipe(all[all.length - 1], { x: 100 }, { x: 220 });
    expect(left()).toBe(0);
  });

  it("@CORE-541 AC8 the toast follows the finger and springs back after a short drag", async () => {
    const toast = await phoneToast();
    pointer(toast, "pointerdown", { x: 200, t: 0 });
    pointer(toast, "pointermove", { x: 225, t: 1000 });
    expect(toast.style.transform).toBe("translateX(25px)");
    pointer(toast, "pointerup", { x: 225, t: 1000 });
    expect(toast.style.transform).toBe("");
    expect(left()).toBe(1);
  });

  it("@CORE-541 AC8 a quick flick dismisses even when it is short", async () => {
    const toast = await phoneToast();
    pointer(toast, "pointerdown", { y: 200, t: 0 });
    pointer(toast, "pointermove", { y: 176, t: 20 });
    pointer(toast, "pointerup", { y: 176, t: 20 });
    expect(left()).toBe(0);
  });

  it("@CORE-541 AC8 a cancelled touch keeps the toast", async () => {
    const toast = await phoneToast();
    pointer(toast, "pointerdown", { y: 200, t: 0 });
    pointer(toast, "pointermove", { y: 100, t: 1000 });
    pointer(toast, "pointercancel", { y: 100, t: 1000 });
    expect(left()).toBe(1);
    expect(toast.style.transform).toBe("");
  });

  it("@CORE-541 AC8 a mouse drag does not dismiss", async () => {
    swipe(await toastAt(1366), { y: 120 }, { y: 200 }, "mouse");
    expect(left()).toBe(1);
  });

  it("@CORE-541 AC8 a drag that starts on the button does not press it", async () => {
    window.innerWidth = 390;
    mountNotifications();
    await vi.waitFor(() => expect(document.body.querySelector(".notif-hub--mobile")).not.toBeNull());
    const run = vi.fn();
    useNotifications().show("Couldn't load", "error", undefined, { action: retryAction(run) });
    await vi.waitFor(() => expect(document.body.querySelector(".notif-toast__action")).not.toBeNull());
    const button = document.body.querySelector<HTMLElement>(".notif-toast__action")!;
    pointer(button, "pointerdown", { x: 200, t: 0 });
    pointer(button, "pointermove", { x: 220, t: 1000 });
    pointer(button, "pointerup", { x: 220, t: 1000 });
    button.click();
    expect(run).not.toHaveBeenCalled();
  });

  it("@CORE-541 AC9 a toast under a finger does not time out, and resumes with the time it had left", async () => {
    vi.useFakeTimers();
    window.innerWidth = 390;
    mountNotifications();
    await vi.advanceTimersByTimeAsync(200);
    useNotifications().show("Saved", "success");
    await vi.advanceTimersByTimeAsync(5_000);
    const toast = document.body.querySelector<HTMLElement>(".notif-toast")!;
    pointer(toast, "pointerdown", {});
    await vi.advanceTimersByTimeAsync(10_000);
    expect(left()).toBe(1);
    pointer(toast, "pointerup", {});
    await vi.advanceTimersByTimeAsync(2_500);
    expect(left()).toBe(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(left()).toBe(0);
  });
});
