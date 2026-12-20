import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import en from "@i18n/en.json";
import type { ThemePreference } from "@stores";
import AppUserMenuPanel from "./AppUserMenuPanel.vue";

const mountedWrappers: VueWrapper[] = [];

afterEach(() => {
  for (const w of mountedWrappers.splice(0)) w.unmount();
  document.body.innerHTML = "";
});

function mountPanel(overrides: Partial<{
  themePreference: ThemePreference;
  canChangePassword: boolean;
  channel: string | null;
  version: string;
  hasReports: boolean;
  glassTransparency: number;
}> = {}) {
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });

  const wrapper = mount(AppUserMenuPanel, {
    props: {
      name: "Ana López",
      email: "ana.lopez@clinic.mx",
      roleLabel: "Administrator",
      initials: "AL",
      region: "MX",
      themePreference: "system",
      locale: "en",
      canChangePassword: true,
      version: "Version 1.1.0.105",
      channel: "DEV",
      ...overrides,
    },
    global: { plugins: [i18n, vuetify] },
    attachTo: document.body,
  });
  mountedWrappers.push(wrapper);
  return wrapper;
}

function choices(wrapper: VueWrapper, testid: string) {
  return wrapper.get(`[data-testid="${testid}"]`).findAll('[role="radio"]');
}

describe("AppUserMenuPanel — NEO-102 account menu (icon rows + action pair)", () => {
  it("shows who is signed in: name, email, role and region", () => {
    const text = mountPanel().text();
    expect(text).toContain("Ana López");
    expect(text).toContain("ana.lopez@clinic.mx");
    expect(text).toContain("Administrator");
    expect(text).toContain("MX");
  });

  it("theme is three icons (Light / Dark / Auto), named for screen readers, the current one checked", () => {
    const options = choices(mountPanel({ themePreference: "system" }), "user-menu-theme");
    expect(options.map((o) => o.attributes("aria-label"))).toEqual(["Light", "Dark", "Auto"]);
    expect(options.every((o) => o.find("svg.app-icon").exists())).toBe(true);
    expect(options.map((o) => o.attributes("aria-checked"))).toEqual(["false", "false", "true"]);
  });

  it("picking a theme emits set-theme and keeps the menu open", async () => {
    const wrapper = mountPanel();
    await choices(wrapper, "user-menu-theme")[1]!.trigger("click");
    expect(wrapper.emitted("set-theme")?.[0]).toEqual(["dark"]);
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it("language is three flags (SVG, not emoji) named in each language's own name; picking one emits change-locale and close", async () => {
    const wrapper = mountPanel();
    const options = choices(wrapper, "user-menu-language");
    expect(options.map((o) => o.attributes("aria-label"))).toEqual(["English", "Polski", "Español (MX)"]);
    expect(options.every((o) => o.find("svg.app-flag").exists())).toBe(true);
    expect(options[0]!.attributes("aria-checked")).toBe("true");
    await options[1]!.trigger("click");
    expect(wrapper.emitted("change-locale")?.[0]).toEqual(["pl"]);
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("password and log out are a matching pair of buttons", async () => {
    const wrapper = mountPanel({ canChangePassword: true });
    const password = wrapper.get('[data-testid="user-menu-change-password"]');
    const logout = wrapper.get('[data-testid="user-menu-logout"]');
    expect(password.classes()).toContain("user-menu__action");
    expect(logout.classes()).toContain("user-menu__action");
    expect(password.text()).toBe("Password");
    expect(password.attributes("aria-label")).toBe("Change password");
    expect(logout.text()).toContain("Log out");

    await password.trigger("click");
    expect(wrapper.emitted("change-password")).toHaveLength(1);
    await logout.trigger("click");
    expect(wrapper.emitted("logout")).toHaveLength(1);
    expect(wrapper.emitted("close")).toHaveLength(2);
  });

  it("a Google-only account gets no password button, and log out spans the row", () => {
    const wrapper = mountPanel({ canChangePassword: false });
    expect(wrapper.find('[data-testid="user-menu-change-password"]').exists()).toBe(false);
    expect(wrapper.find(".user-menu__actions--single").exists()).toBe(true);
  });

  it("ends with the app version, plus the channel tag on non-prod builds only", () => {
    const dev = mountPanel().get('[data-testid="user-menu-version"]');
    expect(dev.text()).toContain("Version 1.1.0.105");
    expect(dev.text()).toContain("DEV");

    const prod = mountPanel({ channel: null }).get('[data-testid="user-menu-version"]');
    expect(prod.text()).not.toContain("DEV");

    expect(mountPanel({ version: "" }).find('[data-testid="user-menu-version"]').exists()).toBe(false);
  });

  // NEO-154: the chosen language is told apart by its tile only, no ring on the flag.
  it("marks the chosen language by its tile, without a ring around the flag", () => {
    const panelSource = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "AppUserMenuPanel.vue"), "utf-8");
    expect(panelSource).not.toMatch(/user-menu__choice--on\s*:deep\(\.app-flag\)/);
    const on = mountPanel().findAll('[data-testid="user-menu-language"] [role="radio"]').filter((o) => o.attributes("aria-checked") === "true");
    expect(on).toHaveLength(1);
    expect(on[0].classes()).toContain("user-menu__choice--on");
  });

  it("@CORE-412 AC1 a Transparency slider sits directly above Report a problem and emits its value", async () => {
    const wrapper = mountPanel({ glassTransparency: 60 });
    const rows = wrapper.findAll(".user-menu__row").map((r) => r.attributes("data-testid"));
    expect(rows.indexOf("user-menu-transparency")).toBeGreaterThan(-1);
    expect(rows.indexOf("user-menu-transparency")).toBe(rows.indexOf("user-menu-report-problem") - 1);
    const slider = wrapper.get('[data-testid="user-menu-transparency"] input[type="range"]');
    expect(slider.attributes("aria-label")).toBe("Transparency");
    expect((slider.element as HTMLInputElement).value).toBe("60");
    await slider.setValue(85);
    expect(wrapper.emitted("set-glass-transparency")?.[0]).toEqual([85]);
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it("hides My reports until the user has sent a report (CORE-158)", () => {
    const wrapper = mountPanel();
    expect(wrapper.find('[data-testid="user-menu-report-problem"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="user-menu-my-reports"]').exists()).toBe(false);
  });

  it("My reports sits under Feedback once the user has reports and emits my-reports then close", async () => {
    const wrapper = mountPanel({ hasReports: true });
    const rows = wrapper.findAll(".user-menu__row").map((r) => r.attributes("data-testid"));
    expect(rows.indexOf("user-menu-my-reports")).toBe(rows.indexOf("user-menu-report-problem") + 1);
    await wrapper.get('[data-testid="user-menu-my-reports"]').trigger("click");
    expect(wrapper.emitted("my-reports")).toHaveLength(1);
    expect(wrapper.emitted("close")).toHaveLength(1);
  });
});
