import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import EmailSendList from "./EmailSendList.vue";
import type { EmailSend } from "../../composables/emailSend";

/** NEO-280: one list for every email — status, "probably read" for patients, click device. */
function send(over: Partial<EmailSend>): EmailSend {
  return {
    id: "s1",
    kind: "questionnaire_link",
    sent_to_masked: "j***@example.com",
    status: "delivered",
    status_detail: null,
    status_at: null,
    created_at: "2026-11-29T10:00:00Z",
    questionnaire_request_id: null,
    click_count: 0,
    last_click: null,
    ...over,
  };
}

function mountList(sends: EmailSend[], recipient?: "patient" | "practitioner") {
  return mount(EmailSendList, {
    props: { sends, formatDateTime: (v: string) => v.slice(0, 10), recipient },
    global: { plugins: [createI18n({ legacy: false, locale: "en", messages: { en } })] },
  });
}

const text = en as Record<string, string>;

describe("EmailSendList", () => {
  it("@NEO-280 AC8 shows the empty text when nothing was sent", () => {
    const w = mountList([]);
    expect(w.text()).toContain(text["app.clinical.email.historyEmpty"]);
  });

  it("@NEO-280 AC4 falls back to the last reliable status when no open signal arrived", () => {
    const w = mountList([send({ status: "delivered" })]);
    expect(w.find('[data-testid="send-email-row-delivered"]').exists()).toBe(true);
    expect(w.text()).not.toContain(text["app.clinical.email.status.opened"]);
  });

  it("@NEO-280 AC9 labels an open as 'probably read' for patients and 'opened' for doctors", () => {
    const patient = mountList([send({ status: "opened" })], "patient");
    expect(patient.text()).toContain(text["app.clinical.email.status.openedProbably"]);
    const doctor = mountList([send({ status: "opened" })], "practitioner");
    expect(doctor.text()).toContain(text["app.clinical.email.status.opened"]);
    expect(doctor.text()).not.toContain(text["app.clinical.email.status.openedProbably"]);
  });

  it("@NEO-280 AC5 AC8 shows the device, browser and OS of the click", () => {
    const w = mountList([
      send({
        status: "clicked",
        click_count: 1,
        last_click: { clicked_at: "2026-11-29T11:00:00Z", device_type: "mobile", browser: "Safari", browser_version: "18", os: "iOS", os_version: "18" },
      }),
    ]);
    const line = w.find('[data-testid="send-email-click"]').text();
    expect(line).toContain("Safari 18");
    expect(line).toContain("iOS 18");
  });
});
