import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import PatientMoreView from "./PatientMoreView.vue";
import * as api from "../patient/api";

vi.mock("@api", async (orig) => ({ ...(await orig<Record<string, unknown>>()), reportCaught: vi.fn() }));

function mountView(locale: "en" | "pl" | "mx" = "en") {
  const i18n = createI18n({ legacy: false, locale, messages: { en, pl, mx } });
  return mount(PatientMoreView, { global: { plugins: [i18n], stubs: { AppLoadingState: { template: "<div />" }, RouterLink: { template: "<a><slot /></a>" } } } });
}

/** NEO-337 AC2: three read-only lists with an empty state each, and an error state, in every language. */
describe("PatientMoreView", () => {
  it("@NEO-337 AC2 shows the three empty states when the patient has nothing on file", async () => {
    vi.spyOn(api, "fetchStudies").mockResolvedValue([]);
    vi.spyOn(api, "fetchDocuments").mockResolvedValue([]);
    vi.spyOn(api, "fetchConsents").mockResolvedValue([]);
    const w = mountView();
    await flushPromises();
    expect(w.text()).toContain(en["patientMore.studiesNone"]);
    expect(w.text()).toContain(en["patientMore.documentsNone"]);
    expect(w.text()).toContain(en["patientMore.consentsNone"]);
  });

  it("@NEO-337 AC2 lists the records and says so in Spanish for mx; a failed load shows the error", async () => {
    vi.spyOn(api, "fetchStudies").mockResolvedValue([{ id: "s1", study_date: null, status: "done", study_type: null }]);
    vi.spyOn(api, "fetchDocuments").mockResolvedValue([{ id: "d1", filename: "report.pdf", mime_type: null, created_at: "2026-12-01T10:00:00Z" }]);
    vi.spyOn(api, "fetchConsents").mockResolvedValue([{ id: "c1", purpose: "Treatment", granted_at: "2026-12-01T10:00:00Z", withdrawn_at: "2026-12-02T10:00:00Z" }]);
    const w = mountView("mx");
    await flushPromises();
    expect(w.findAll("[data-testid=patient-study-item]")).toHaveLength(1);
    expect(w.text()).toContain("report.pdf");
    expect(w.text()).toContain(mx["patientMore.withdrawn"]);

    vi.spyOn(api, "fetchStudies").mockRejectedValue(new Error("boom"));
    const failed = mountView();
    await flushPromises();
    expect(failed.find("[data-testid=patient-more-error]").exists()).toBe(true);
  });

  it("@CORE-771 AC11 links every built patient screen from the More tab", async () => {
    vi.spyOn(api, "fetchStudies").mockResolvedValue([]);
    vi.spyOn(api, "fetchDocuments").mockResolvedValue([]);
    vi.spyOn(api, "fetchConsents").mockResolvedValue([]);
    const w = mountView();
    await flushPromises();
    for (const key of ["progress", "night", "assistant", "path", "pain"]) {
      expect(w.find(`[data-testid=patient-more-${key}]`).exists()).toBe(true);
    }
  });
});
