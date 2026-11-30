import { describe, it, expect, afterEach } from "vitest";
import { nextTick } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import { createI18n } from "vue-i18n";
import { createPinia } from "pinia";
import en from "@i18n/en.json";
import SendEmailDialog from "./SendEmailDialog.vue";
import EmailLanguageSelect from "./EmailLanguageSelect.vue";
import type { ChecklistItem, EmailSend } from "../../composables/usePatientChecklist";

/** NEO-192: the "Send by email" dialog — what is pre-checked, what gets sent, how the history reads. */
const mounted: VueWrapper[] = [];
afterEach(() => {
  for (const w of mounted.splice(0)) w.unmount();
  document.body.innerHTML = "";
});

function item(key: string, status: ChecklistItem["status"]): ChecklistItem {
  return {
    key,
    templateKey: key,
    label: key,
    fillMode: "patient",
    group: "patient",
    category: "document",
    status,
    completed_at: null,
    history: [],
    pending_request_id: null,
    actions: { qr: true, fill: null, form: null, print: true, upload: true },
  } as ChecklistItem;
}

const SENDS: EmailSend[] = [
  { id: "s1", kind: "questionnaire_link", sent_to_masked: "l***@example.mx", status: "bounced", status_detail: "Mailbox does not exist", status_at: null, created_at: "2026-09-29T10:00:00Z", questionnaire_request_id: null, click_count: 0, last_click: null },
  { id: "s2", kind: "questionnaire_link", sent_to_masked: "l***@example.mx", status: "delivered", status_detail: null, status_at: null, created_at: "2026-09-28T10:00:00Z", questionnaire_request_id: null, click_count: 0, last_click: null },
];

async function mountDialog(props: Record<string, unknown> = {}) {
  const w = mount(SendEmailDialog, {
    props: {
      modelValue: true,
      items: [item("informedConsent", "done"), item("medicalHistory", "missing"), item("stopBang", "pending_patient")],
      openKeys: ["medicalHistory", "stopBang"],
      recipient: "l***@example.mx",
      language: "mx",
      sends: SENDS,
      sending: false,
      error: null,
      itemTitle: (i: ChecklistItem) => i.key,
      formatDateTime: (v: string) => v.slice(0, 10),
      ...props,
    },
    global: {
      plugins: [
        createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives }),
        createI18n({ legacy: false, locale: "en", messages: { en } }),
        createPinia(),
      ],
    },
    attachTo: document.body,
  });
  mounted.push(w);
  await nextTick();
  await nextTick();
  return w;
}

function checkbox(key: string): HTMLInputElement {
  return document.querySelector(`[data-testid=send-email-item-${key}] input`) as HTMLInputElement;
}

describe("SendEmailDialog (NEO-192)", () => {
  it("pre-checks only what the patient hasn't done and shows where it goes", async () => {
    await mountDialog();
    expect(checkbox("medicalHistory").checked).toBe(true);
    expect(checkbox("stopBang").checked).toBe(true);
    expect(checkbox("informedConsent").checked).toBe(false);
    expect(document.querySelector("[data-testid=send-email-to]")?.textContent).toContain("l***@example.mx");
    expect(document.body.textContent).toContain(en["app.clinical.email.spamHint"]);
  });

  it("sends the checked documents and the confirmation choice", async () => {
    const w = await mountDialog();
    checkbox("stopBang").click();
    await nextTick();
    (document.getElementById("send-email-form") as HTMLFormElement).requestSubmit();
    await nextTick();
    expect(w.emitted("send")).toEqual([[{ items: ["medicalHistory"], copyToMe: false, language: "mx" }]]);
  });

  // NEO-277: while sending the form is locked; a failure stays inline so the sender can retry.
  it("locks the documents while sending and shows a failure inline", async () => {
    await mountDialog({ sending: true });
    expect(checkbox("medicalHistory").disabled).toBe(true);
    document.body.innerHTML = "";
    await mountDialog({ error: "The email couldn't be sent. Try again." });
    expect(document.querySelector("[data-testid=send-email-error]")?.textContent).toContain("couldn't be sent");
  });

  // CORE-268: the sender sees the mail language, it starts at the recipient's own, and a change applies to this send.
  it("shows the language picker preselected with the recipient's language", async () => {
    const w = await mountDialog({ language: "pl" });
    expect(document.querySelector("[data-testid=email-language]")).not.toBeNull();
    expect(w.findComponent(EmailLanguageSelect).props("modelValue")).toBe("pl");
    expect(document.querySelector("[data-testid=email-language]")!.getAttribute("aria-label")).toContain(en["app.language.pl"]);
  });

  it("sends the language the sender picked instead of the recipient's", async () => {
    const w = await mountDialog({ language: "mx" });
    w.findComponent(EmailLanguageSelect).vm.$emit("update:modelValue", "en");
    await nextTick();
    (document.getElementById("send-email-form") as HTMLFormElement).requestSubmit();
    await nextTick();
    expect(w.emitted("send")).toEqual([[{ items: ["medicalHistory", "stopBang"], copyToMe: false, language: "en" }]]);
  });

  it("starts from the recipient's language again on the next opening", async () => {
    const w = await mountDialog({ language: "mx" });
    w.findComponent(EmailLanguageSelect).vm.$emit("update:modelValue", "en");
    await w.setProps({ modelValue: false });
    await w.setProps({ modelValue: true });
    await nextTick();
    expect(w.findComponent(EmailLanguageSelect).props("modelValue")).toBe("mx");
  });

  // NEO-272: hint behind an "i" button, spam note as an info alert, language as a flag in the header corner.
  it("explains the confirmation copy behind an info button, not as always-visible text", async () => {
    await mountDialog();
    const btn = document.querySelector("[data-testid=send-email-copy-info]") as HTMLElement | null;
    expect(btn).not.toBeNull();
    expect(btn!.tagName).toBe("BUTTON");
    expect(btn!.getAttribute("aria-label")).toBe(en["app.clinical.email.copyToMeInfoLabel"]);
    expect(document.body.textContent).not.toContain(en["app.clinical.email.copyToMeHint"]);
  });

  it("shows the spam note as an info alert", async () => {
    await mountDialog();
    const alert = document.querySelector("[data-testid=send-email-spam-alert]");
    expect(alert).not.toBeNull();
    expect(alert!.textContent).toContain(en["app.clinical.email.spamHint"]);
  });

  it("puts the language flag in the dialog header, labelled for assistive tech", async () => {
    await mountDialog({ language: "pl" });
    const flag = document.querySelector("[data-testid=email-language]") as HTMLElement | null;
    expect(flag).not.toBeNull();
    expect(flag!.getAttribute("aria-label")).toContain(en["app.language.pl"]);
    expect(flag!.closest("[data-testid=send-email-header-slot]")).not.toBeNull();
  });

  it("shows each past email's delivery status, a bounce as 'Didn't arrive'", async () => {
    await mountDialog();
    expect(document.querySelector("[data-testid=send-email-row-bounced]")?.textContent).toContain(en["app.clinical.email.status.bounced"]);
    expect(document.querySelector("[data-testid=send-email-row-delivered]")?.textContent).toContain(en["app.clinical.email.status.delivered"]);
  });

  it("without an email on the record: a warning and no Send button", async () => {
    await mountDialog({ recipient: null });
    expect(document.body.textContent).toContain(en["app.clinical.email.noEmail"]);
    expect(document.querySelector("button[form=send-email-form]")).toBeNull();
    expect(document.querySelector("[data-testid=email-language]")).toBeNull();
  });
});
