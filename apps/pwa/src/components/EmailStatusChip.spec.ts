import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import EmailStatusChip from "./EmailStatusChip.vue";

function chip(props: InstanceType<typeof EmailStatusChip>["$props"]) {
  return mount(EmailStatusChip, {
    props,
    global: { plugins: [createI18n({ legacy: false, locale: "en", messages: { en } })] },
  });
}

describe("EmailStatusChip (NEO-280)", () => {
  it("@NEO-280 AC4 a delivered-only email is labeled Delivered, never unread or read", () => {
    const text = chip({ status: "delivered" }).text();
    expect(text).toBe("Delivered");
    expect(text.toLowerCase()).not.toContain("unread");
    expect(text.toLowerCase()).not.toContain("read");
  });

  it("@NEO-280 AC4 AC9 an open is shown as the best-effort Probably read", () => {
    expect(chip({ status: "opened" }).text()).toBe("Probably read");
  });

  it("@NEO-280 AC5 AC8 a click shows device, browser and OS", () => {
    const wrapper = chip({
      status: "clicked",
      click: { clicked_at: "2026-12-01T10:00:00Z", device_type: "mobile", browser: "Safari", os: "iOS" },
    });
    expect(wrapper.get('[data-testid="email-click-device"]').text()).toBe("· Phone · Safari · iOS");
  });

  it("@NEO-280 AC8 no click means no device text", () => {
    expect(chip({ status: "sent" }).find('[data-testid="email-click-device"]').exists()).toBe(false);
  });
});
