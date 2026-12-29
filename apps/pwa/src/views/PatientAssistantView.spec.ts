import { afterEach, describe, it, expect, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createRouter, createMemoryHistory } from "vue-router";
import PatientAssistantView from "./PatientAssistantView.vue";

const messages = {
  "patientAssistant.title": "Ask the assistant",
  "patientAssistant.inputLabel": "Ask a question or search",
  "patientAssistant.placeholder": "Type your question",
  "patientAssistant.send": "Ask",
  "patientAssistant.privacyTitle": "Before you ask",
  "patientAssistant.privacyBody": "The AI assistant receives only the text of your question. Your appointments and results are added by the app, without sending them to the model. Do not write data that identifies you.",
  "patientAssistant.accept": "I agree",
  "patientAssistant.hint": "I answer with the NeoSleep website, the FAQ and your own data.",
  "patientAssistant.q.apnea": "What is sleep apnea?",
  "patientAssistant.q.results": "When will I notice results?",
  "patientAssistant.q.jaw": "My jaw hurts when I wake up",
  "patientAssistant.q.visit": "When is my next appointment?",
  "patientAssistant.a.apnea": "The throat muscles relax during sleep and block the airflow, which causes repeated pauses in breathing. Your sleep study measures how many pauses you have per hour.",
  "patientAssistant.a.results": "Most people notice improvement in the first or second week. Fully adapting usually takes two to four weeks, and your device is adjusted at your follow-up visit.",
  "patientAssistant.a.jaw": "Warm compresses for 15 to 20 minutes and a gentle massage usually help. If the pain continues or your bite does not return to normal, tell your dentist.",
  "patientAssistant.a.visit": "Thursday, January 14: follow-up and adjustment of your device. You can confirm it or ask for another time.",
  "patientAssistant.a.fallback": "I do not have a safe answer for that. I will pass this to your clinic, which can help you.",
  "patientAssistant.src.faq": "FAQ",
  "patientAssistant.src.study": "Your sleep study",
  "patientAssistant.src.web": "NeoSleep website",
  "patientAssistant.src.care": "Caring for your device",
  "patientAssistant.src.agenda": "Your agenda",
  "patientAssistant.src.none": "No source",
  "patientAssistant.act.rest": "See my rest",
  "patientAssistant.act.path": "See my path",
  "patientAssistant.act.clinic": "Contact my clinic",
  "patientAssistant.act.visit": "See my appointment",
  "patientAssistant.again": "Another question",
  "patientAssistant.disclaimer": "AI can make mistakes and does not diagnose. In an emergency, call 911.",
  "patientAssistant.quickLabel": "Shortcuts",
  "patientAssistant.quick.appointments": "Appointments",
  "patientAssistant.quick.tasks": "Tasks",
  "patientAssistant.quick.orders": "Orders",
  "patientAssistant.quick.pain": "It hurts",
  "patientDemo.chip": "Sample"
};

let routerRef: ReturnType<typeof createRouter>;
function mountView() {
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en: messages } });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:p(.*)*", component: { template: "<i/>" } }] });
  routerRef = router;
  return mount(PatientAssistantView, {
    global: { plugins: [i18n, router], stubs: { AppButton: { template: "<button><slot /></button>" } } },
  });
}

async function accept(w: ReturnType<typeof mountView>): Promise<void> {
  await w.get('[data-testid="assistant-accept"]').trigger("click");
}

describe("PatientAssistantView", () => {
  afterEach(() => vi.useRealTimers());

  it("@CORE-771 AC8 shows the privacy note before asking and the demo chip", () => {
    const w = mountView();
    expect(w.get('[data-testid="assistant-privacy"]').text()).toContain("receives only the text of your question");
    expect(w.find('[data-testid="patient-demo-chip"]').exists()).toBe(true);
    expect(w.find('[data-testid="assistant-quick-apnea"]').exists()).toBe(false);
  });

  it("@CORE-771 AC8 tapping a quick question shows its answer and the disclaimer", async () => {
    vi.useFakeTimers();
    const w = mountView();
    await accept(w);
    await w.get('[data-testid="assistant-quick-jaw"]').trigger("click");
    await vi.advanceTimersByTimeAsync(5000);
    expect(w.get('[data-testid="assistant-answer"]').text()).toContain("Warm compresses");
    expect(w.get('[data-testid="assistant-disclaimer"]').text()).toContain("call 911");
    expect(w.find('[data-testid="assistant-again"]').exists()).toBe(true);
  });

  it("@CORE-771 AC8 free text gets the fallback answer", async () => {
    vi.useFakeTimers();
    const w = mountView();
    await accept(w);
    await w.get('[data-testid="assistant-input"]').setValue("what is the weather");
    await w.get("form").trigger("submit");
    await vi.advanceTimersByTimeAsync(5000);
    expect(w.get('[data-testid="assistant-answer"]').text()).toContain("pass this to your clinic");
  });

  it("@CORE-771 AC8 shows the quick row only after consent and each icon navigates", async () => {
    const w = mountView();
    expect(w.find('[data-testid="assistant-quickrow"]').exists()).toBe(false);
    await accept(w);
    expect(w.findAll('[data-testid="assistant-quickrow"] button')).toHaveLength(4);
    const targets: Record<string, string> = { appointments: "/p/cita", tasks: "/p/tareas", orders: "/p/mas", pain: "/p/dolor" };
    for (const [id, to] of Object.entries(targets)) {
      await w.get(`[data-testid="assistant-qa-${id}"]`).trigger("click");
      await flushPromises();
      expect(routerRef.currentRoute.value.path).toBe(to);
    }
    expect(w.get('[data-testid="assistant-qa-orders"]').find('[data-testid="patient-demo-chip"]').exists()).toBe(true);
  });
});
