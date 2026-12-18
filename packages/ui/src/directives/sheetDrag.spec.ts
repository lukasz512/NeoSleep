// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { vSheetDrag, type SheetDismiss } from "./sheetDrag";

function sheet(dismiss: SheetDismiss | null, sheetClass = "v-bottom-sheet") {
  document.body.innerHTML = `
    <div class="v-overlay v-overlay--active ${sheetClass}">
      <div class="v-overlay__content">
        <div id="root">
          <header class="app-dialog-header"><h2>Title</h2><button>X</button></header>
          <div id="body"><input id="name" /><p id="text">content</p></div>
        </div>
      </div>
    </div>`;
  const el = document.getElementById("root")!;
  vSheetDrag.mounted!(el, { value: dismiss } as never, null as never, null as never);
  return el;
}

function touch(target: Element, type: string, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", { value: type === "touchend" ? [] : [{ clientX: 100, clientY: y }] });
  target.dispatchEvent(event);
  return event;
}

function drag(target: Element, from: number, to: number) {
  touch(target, "touchstart", from);
  for (let i = 1; i <= 5; i++) touch(target, "touchmove", from + ((to - from) * i) / 5);
  touch(target, "touchend", to);
}

const header = () => document.querySelector("h2")!;
const panel = () => document.querySelector<HTMLElement>(".v-overlay__content")!;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("vSheetDrag", () => {
  it("@CORE-593 AC1 dismisses after a long drag down from the header", () => {
    const dismiss = vi.fn();
    sheet(dismiss);
    drag(header(), 10, 250);
    expect(dismiss).toHaveBeenCalledWith(false);
  });

  it("@CORE-593 AC1 follows the finger and snaps back after a short drag", () => {
    const dismiss = vi.fn();
    sheet(dismiss);
    touch(header(), "touchstart", 10);
    touch(header(), "touchmove", 40);
    expect(panel().style.translate).toBe("0px 30px");
    touch(header(), "touchend", 40);
    expect(panel().style.translate).toBe("");
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("@CORE-593 AC1 snaps back when the sheet stays open after the dismiss (a confirm came up)", () => {
    sheet(vi.fn());
    drag(header(), 10, 250);
    vi.runAllTimers();
    expect(panel().style.translate).toBe("");
  });

  it("@CORE-593 AC2 leaves a drag on the content alone", () => {
    const dismiss = vi.fn();
    sheet(dismiss);
    const text = document.getElementById("text")!;
    touch(text, "touchstart", 200);
    const move = touch(text, "touchmove", 450);
    touch(text, "touchend", 450);
    expect(move.defaultPrevented).toBe(false);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("@CORE-593 AC2 does not take the gesture from a scrolled area under the finger", () => {
    const dismiss = vi.fn();
    const el = sheet(dismiss);
    el.scrollTop = 80;
    drag(header(), 10, 250);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("@CORE-593 AC3 reports that the sheet was typed into", () => {
    const dismiss = vi.fn();
    sheet(dismiss);
    document.getElementById("name")!.dispatchEvent(new Event("input", { bubbles: true }));
    drag(header(), 10, 250);
    expect(dismiss).toHaveBeenCalledWith(true);
  });

  it("@CORE-593 AC4 does nothing outside a bottom sheet (desktop dialog)", () => {
    const dismiss = vi.fn();
    sheet(dismiss, "v-dialog");
    drag(header(), 10, 250);
    expect(dismiss).not.toHaveBeenCalled();
    expect(panel().style.translate).toBe("");
  });

  it("does nothing when disabled", () => {
    sheet(null);
    drag(header(), 10, 250);
    expect(panel().style.translate).toBe("");
  });
});
