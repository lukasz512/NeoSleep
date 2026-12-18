import { mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import { describe, expect, it } from "vitest";
import AppSpinner from "./AppSpinner.vue";

describe("AppSpinner", () => {
  it("@CORE-545 AC2 renders the standard progress circle", () => {
    const wrapper = mount(AppSpinner, { global: { plugins: [createVuetify()] } });
    expect(wrapper.find(".v-progress-circular").exists()).toBe(true);
  });
});
