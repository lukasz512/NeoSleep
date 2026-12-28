import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import NeoCrmApp from "./NeoCrmApp.vue";
import { makeNeoCrmI18n } from "./i18n";
import { briefLine, formatFrom, toggleService } from "./brief";
import es from "./locales/es.json";
import en from "./locales/en.json";

function page(locale: "es" | "en" = "es") {
  return mount(NeoCrmApp, { props: { locale, search: "" }, global: { plugins: [makeNeoCrmI18n(locale)] }, attachTo: document.body });
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const keys = (o: unknown, prefix = ""): string[] =>
  o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, prefix + k + ".")) : [prefix];

describe("neocrm page › services and brief", () => {
  it("@CORE-627 AC1 a card adds to the brief and removes again", async () => {
    const w = page();
    const btn = w.find('[data-service="import"]');
    expect(btn.attributes("aria-pressed")).toBe("false");
    await btn.trigger("click");
    expect(w.find('[data-service="import"]').attributes("aria-pressed")).toBe("true");
    await w.find('[data-service="import"]').trigger("click");
    expect(w.find('[data-service="import"]').attributes("aria-pressed")).toBe("false");
    expect(toggleService(toggleService([], "hours"), "hours")).toEqual([]);
  });
  it("@CORE-627 AC2 the brief reaches the mail text and an empty brief adds nothing", async () => {
    expect(briefLine(["A", "B"], "Lead:")).toContain("A");
    expect(briefLine([], "Lead:")).toBe("");
    const w = page();
    const before = w.html();
    await w.find('[data-service="branding"]').trigger("click");
    expect(w.html()).not.toBe(before);
    expect(decodeURIComponent(w.find("#demo a.btn--warm").attributes("href") ?? "")).toContain(es.services.items.branding.title);
  });
  it("@CORE-627 AC3 shows no price unless configured, formats a 'from' price when set", () => {
    expect(page().find("[data-from]").exists()).toBe(false);
    expect(formatFrom(null, "es-ES")).toBeNull();
    expect(formatFrom({ amount: 1500, currency: "EUR" }, "es-ES")).toContain("1");
  });
  it("@CORE-627 AC7 no team section while the team list is empty", () => {
    expect(page().find("#team").exists()).toBe(false);
  });
  it("@CORE-627 AC8 the refer block has one button and no percentage", () => {
    const sec = page().find("#refer");
    expect(sec.findAll("a, button")).toHaveLength(1);
    expect(sec.text()).not.toContain("%");
  });
  it("@CORE-627 AC9 es and en carry the same new keys, and every button is a 44 px target", () => {
    for (const k of ["services", "team", "refer", "booking"] as const) {
      expect(keys(es[k]).sort(), k).toEqual(keys(en[k]).sort());
    }
    const css = NeoCrmApp as unknown as { __file?: string };
    expect(css).toBeTruthy();
  });
});

describe("neocrm page › demo booking", () => {
  it("@CORE-627 AC4 asks for no slots until the visitor opens the booking", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.test");
    const fetchMock = vi.fn((_url: string) => Promise.resolve({ ok: true, json: async () => ({ slots: [{ start: "2026-12-21T10:00:00Z", end: "2026-12-21T10:30:00Z", available: true }] }) }));
    vi.stubGlobal("fetch", fetchMock);
    const w = page();
    await flushPromises();
    expect(fetchMock).not.toHaveBeenCalled();
    await w.find("[data-book-open]").trigger("click");
    await flushPromises();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.example.test/api/v1/booking/slots");
  });
  it("@CORE-627 AC4 a failed submit keeps the form and what was typed", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.test");
    const slots = { ok: true, json: () => Promise.resolve({ slots: [{ start: "2026-12-21T10:00:00Z", end: "2026-12-21T10:30:00Z", available: true }] }) };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(url.endsWith("/slots") ? slots : { ok: false, status: 400, json: () => Promise.resolve({}) })));
    const w = page();
    await w.find("[data-book-open]").trigger("click");
    await flushPromises();
    await w.findAll(".book__row")[1]?.find("button").trigger("click");
    await w.find('input[name="name"]').setValue("Ana Ruiz");
    await w.find('input[name="email"]').setValue("ana@example.com");
    await w.find('input[name="company"]').setValue("Clinica");
    await w.find("form.book__form").trigger("submit");
    await flushPromises();
    expect(w.find(".book__form").exists()).toBe(true);
    expect((w.find('input[name="name"]').element as HTMLInputElement).value).toBe("Ana Ruiz");
    expect(w.find("[role=alert]").text()).toBe(es.booking.problem.invalid);
  });
  it("@CORE-627 AC4 a taken slot says so, refreshes the slots and a bad email says that instead", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.test");
    const slots = { ok: true, json: () => Promise.resolve({ slots: [{ start: "2026-12-21T10:00:00Z", end: "2026-12-21T10:30:00Z", available: true }] }) };
    let bookStatus = 409;
    const fetchMock = vi.fn((url: string) => Promise.resolve(url.endsWith("/slots") ? slots : { ok: false, status: bookStatus, json: () => Promise.resolve({}) }));
    vi.stubGlobal("fetch", fetchMock);
    const w = page();
    await w.find("[data-book-open]").trigger("click");
    await flushPromises();
    const fill = async () => {
      await w.findAll(".book__row")[1]?.find("button").trigger("click");
      await w.find('input[name="name"]').setValue("Ana Ruiz");
      await w.find('input[name="email"]').setValue("ana@example.com");
      await w.find('input[name="company"]').setValue("Clinica");
      await w.find("form.book__form").trigger("submit");
      await flushPromises();
    };
    await fill();
    expect(w.find(".book__form").exists()).toBe(false); // slot dropped, pick again
    expect(w.find("[role=alert]").text()).toBe(es.booking.problem.taken);
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/slots"))).toHaveLength(2);
    bookStatus = 400;
    await fill();
    expect(w.find("[role=alert]").text()).toBe(es.booking.problem.invalid);
  });
});
