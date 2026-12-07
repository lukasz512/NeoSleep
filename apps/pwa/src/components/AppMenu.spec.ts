import { describe, it, expect, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick, h } from "vue";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import AppMenu from "./AppMenu.vue";

const mounted: VueWrapper[] = [];
afterEach(() => {
  for (const w of mounted.splice(0)) w.unmount();
  document.body.innerHTML = "";
});

function mountMenu() {
  const vuetify = createVuetify({
    components: vuetifyComponents,
    directives: vuetifyDirectives,
  });
  const wrapper = mount(AppMenu, {
    props: { listClass: "my-list", ariaLabel: "Actions" },
    slots: {
      activator: ({ props }: { props: Record<string, unknown> }) =>
        h("button", { ...props, id: "trigger" }, "open"),
      default: () => h(vuetifyComponents.VListItem, { title: "Item" }),
    },
    global: { plugins: [vuetify] },
    attachTo: document.body,
  });
  mounted.push(wrapper);
  return wrapper;
}

const theme = readFileSync(join(__dirname, "../styles/theme.scss"), "utf-8");
const rule = (selector: string) => {
  const start = theme.indexOf(`${selector} {`);
  return start === -1 ? "" : theme.slice(start, theme.indexOf("}", start));
};

describe("AppMenu", () => {
  it("@CORE-380 AC1 the open panel carries the shared app-menu class and its list", async () => {
    const w = mountMenu();
    await w.find("#trigger").trigger("click");
    await nextTick();
    const panel = document.querySelector(".app-menu");
    expect(panel?.classList.contains("v-overlay__content")).toBe(true);
    const list = panel?.querySelector(".v-list");
    expect(list?.classList.contains("app-menu__list")).toBe(true);
    expect(list?.classList.contains("my-list")).toBe(true);
    expect(list?.getAttribute("aria-label")).toBe("Actions");
  });

  it("@CORE-380 AC1 the panel is told apart from the page: border, shadow and a lifted surface", () => {
    expect(rule(".app-menu")).toMatch(/border:\s*1px solid/);
    expect(rule(".app-menu")).toMatch(/box-shadow:/);
    expect(rule(".app-menu > .app-menu__list")).toMatch(/color-mix\(/);
  });

  it("@CORE-380 AC1 icons keep a fixed gap before the label", () => {
    expect(rule(".app-menu .v-list-item__prepend > .v-icon")).toMatch(
      /margin-inline-end:\s*16px/,
    );
    expect(theme).toMatch(/\.app-menu \.v-list-item__prepend > svg,/);
  });
});
