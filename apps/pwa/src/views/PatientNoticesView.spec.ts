import { afterEach, describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createPinia } from "pinia";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import PatientNoticesView from "./PatientNoticesView.vue";
import * as api from "../patient/api";
import { unreadNotices } from "../patient/notices";

vi.mock("@api", async (orig) => ({ ...(await orig<Record<string, unknown>>()), reportCaught: vi.fn() }));

function mountView(locale: "en" | "pl" | "mx" = "en") {
  const i18n = createI18n({ legacy: false, locale, messages: { en, pl, mx } });
  return mount(PatientNoticesView, { global: { plugins: [i18n, createPinia()], stubs: { AppLoadingState: { template: "<div />" }, AppButton: { template: "<button><slot /></button>" } } } });
}

const notice = (over: Partial<api.PatientNotice> = {}): api.PatientNotice => ({
  id: "n1", type: "system", title: "Visit confirmed", body: "Tuesday 10:00", action_url: null, read_at: null, created_at: "2026-12-01T10:00:00Z", ...over,
});

describe("PatientNoticesView", () => {
  afterEach(() => vi.restoreAllMocks());

  it("@NEO-346 AC3 shows the empty state, and the error state when the load fails", async () => {
    vi.spyOn(api, "fetchNotices").mockResolvedValue({ items: [], unread: 0 });
    let w = mountView("pl");
    await flushPromises();
    expect(w.text()).toContain(pl["patientNotices.none"]);
    vi.spyOn(api, "fetchNotices").mockRejectedValue(new Error("boom"));
    w = mountView();
    await flushPromises();
    expect(w.find("[data-testid=patient-notices-error]").exists()).toBe(true);
  });

  it("@NEO-346 AC3 marking a notice read clears its unread mark and refreshes the count", async () => {
    const fetch = vi.spyOn(api, "fetchNotices");
    fetch.mockResolvedValueOnce({ items: [notice()], unread: 1 });
    vi.spyOn(api, "markNoticeRead").mockResolvedValue(notice({ read_at: "2026-12-01T11:00:00Z" }));
    fetch.mockResolvedValueOnce({ items: [notice({ read_at: "2026-12-01T11:00:00Z" })], unread: 0 });
    const w = mountView();
    await flushPromises();
    expect(w.findAll("[data-testid=patient-notice-unread]")).toHaveLength(1);
    await w.find("[data-testid=patient-notice-read]").trigger("click");
    await flushPromises();
    expect(w.findAll("[data-testid=patient-notice-unread]")).toHaveLength(0);
    expect(unreadNotices.value).toBe(0);
  });
});
