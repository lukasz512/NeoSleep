import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import AuthOrbs from "./AuthOrbs.vue";

describe("AuthOrbs", () => {
  it("@CORE-376 AC1 renders the three overlapping orbs and mounts and unmounts without a render error", () => {
    const errors: unknown[] = [];
    const wrapper = mount(AuthOrbs, {
      global: { config: { errorHandler: (err: unknown) => void errors.push(err) } },
    });
    expect(wrapper.findAll(".auth-orbs__anchor")).toHaveLength(3);
    expect(wrapper.find(".auth-orbs__anchor--big").exists()).toBe(true);
    expect(wrapper.find(".auth-orbs__anchor--medium").exists()).toBe(true);
    expect(wrapper.find(".auth-orbs__anchor--small").exists()).toBe(true);
    wrapper.unmount();
    expect(errors).toEqual([]);
  });
});
