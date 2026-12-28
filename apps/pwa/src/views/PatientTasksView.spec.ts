import { afterEach, describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import PatientTasksView from "./PatientTasksView.vue";
import * as api from "../patient/api";

vi.mock("@api", async (orig) => ({ ...(await orig<Record<string, unknown>>()), reportCaught: vi.fn() }));

function mountView(locale: "en" | "pl" | "mx" = "en") {
  const i18n = createI18n({ legacy: false, locale, messages: { en, pl, mx } });
  return mount(PatientTasksView, {
    global: { plugins: [i18n], stubs: { AppLoadingState: { template: "<div />" }, AppButton: { template: "<button><slot /></button>" } } },
  });
}

describe("PatientTasksView", () => {
  afterEach(() => vi.restoreAllMocks());

  it("@NEO-347 AC3 shows the empty state in every locale and the error state when the load fails", async () => {
    vi.spyOn(api, "fetchTasks").mockResolvedValue({ items: [] });
    for (const [locale, bundle] of [["en", en], ["pl", pl], ["mx", mx]] as const) {
      const w = mountView(locale);
      await flushPromises();
      expect(w.text()).toContain(bundle["patientTasks.none"]);
    }
    vi.spyOn(api, "fetchTasks").mockRejectedValue(new Error("boom"));
    const w = mountView();
    await flushPromises();
    expect(w.find("[data-testid=patient-tasks-error]").exists()).toBe(true);
  });

  it("@NEO-347 AC3 starting a task asks for that task only and opens the clinic flow with the issued token", async () => {
    vi.spyOn(api, "fetchTasks").mockResolvedValue({
      items: [
        { key: "stopBang", label: "STOP-Bang", kind: "form" },
        { key: "consent", label: "Consent", kind: "consent" },
      ],
    });
    const start = vi.spyOn(api, "startTasks").mockResolvedValue({ token: "tok123" });
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    const w = mountView();
    await flushPromises();
    expect(w.findAll("[data-testid=patient-task-item]")).toHaveLength(2);
    await w.findAll("[data-testid=patient-task-start]")[0]!.trigger("click");
    await flushPromises();
    expect(start).toHaveBeenCalledWith(["stopBang"]);
    expect(assign).toHaveBeenCalledWith("/q#tok123");
    vi.unstubAllGlobals();
  });
});
