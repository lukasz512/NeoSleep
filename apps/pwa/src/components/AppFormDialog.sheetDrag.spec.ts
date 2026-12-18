import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { h, nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import en from "../../../../packages/i18n/en.json";
import AppFormDialog from "./AppFormDialog.vue";

const mounted: VueWrapper[] = [];

async function mountSheet(props: Record<string, unknown> = {}) {
  const w = mount(AppFormDialog, {
    props: { modelValue: true, title: "New item", ...props },
    slots: { default: () => h("input", { class: "field" }) },
    global: {
      plugins: [
        createPinia(),
        createVuetify({ components, directives, display: { mobileBreakpoint: "sm", thresholds: { xs: 0, sm: 100000 } } }),
        createI18n({ legacy: false, locale: "en", messages: { en } }),
      ],
    },
    attachTo: document.body,
  });
  mounted.push(w);
  await nextTick();
  await nextTick();
  return w;
}

function touch(target: Element, type: string, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", { value: type === "touchend" ? [] : [{ clientX: 100, clientY: y }] });
  target.dispatchEvent(event);
}

async function swipeDown() {
  const title = document.querySelector("[data-testid=app-dialog-header-title]")!;
  touch(title, "touchstart", 10);
  touch(title, "touchmove", 100);
  touch(title, "touchmove", 300);
  touch(title, "touchend", 300);
  await nextTick();
  await nextTick();
}

function type() {
  document.querySelector(".field")!.dispatchEvent(new Event("input", { bubbles: true }));
}

const asked = () => document.querySelector("[data-testid=app-confirm-dialog]") !== null;

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount());
  document.body.innerHTML = "";
});

describe("AppFormDialog swipe to close", () => {
  it("@CORE-593 AC1 an untouched sheet closes", async () => {
    const w = await mountSheet();
    await swipeDown();
    expect(w.emitted("update:modelValue")).toEqual([[false]]);
  });

  it("@CORE-593 AC3 asks first after typing, and closes only on Discard", async () => {
    const w = await mountSheet();
    type();
    await swipeDown();
    expect(asked()).toBe(true);
    expect(w.emitted("update:modelValue")).toBeUndefined();
  });

  it("@CORE-593 AC3 asks first when the caller marks the sheet dirty", async () => {
    const w = await mountSheet({ dirty: true });
    await swipeDown();
    expect(asked()).toBe(true);
    expect(w.emitted("update:modelValue")).toBeUndefined();
  });

  it("@CORE-593 AC3 hands the close to a caller that asks itself", async () => {
    const w = await mountSheet({ confirmsClose: true, onClose: () => {} });
    type();
    await swipeDown();
    expect(asked()).toBe(false);
    expect(w.emitted("close")).toHaveLength(1);
  });

  it("@CORE-593 AC3 a persistent sheet stays", async () => {
    const w = await mountSheet({ persistent: true });
    await swipeDown();
    expect(w.emitted("update:modelValue")).toBeUndefined();
    expect(w.emitted("close")).toBeUndefined();
  });
});
