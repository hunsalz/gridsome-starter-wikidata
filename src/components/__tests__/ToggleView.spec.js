import { mount } from "@vue/test-utils";
import ToggleView from "../ToggleView.vue";
import Vue from "vue";
import { DASHBOARD, FAVORITES } from "../js/View";

// Mock event bus
const mockEventBus = new Vue();
Vue.prototype.$eventBus = mockEventBus;

describe("ToggleView", () => {
  it("renders toggle view button with stub", () => {
    const wrapper = mount(ToggleView, {
      stubs: {
        svg: true
      }
    });
    expect(wrapper.find("button").exists()).toBe(true);
  });

  it("announces the next view and switches in both directions", async () => {
    const wrapper = mount(ToggleView);
    const emitSpy = jest.spyOn(wrapper.vm.$eventBus, "$emit");
    const button = wrapper.find("button");

    expect(button.attributes("aria-label")).toBe("Switch to favorites view");
    await button.trigger("click");
    expect(emitSpy).toHaveBeenLastCalledWith("toggleView", FAVORITES);
    expect(button.attributes("aria-label")).toBe("Switch to dashboard view");

    await button.trigger("click");
    expect(emitSpy).toHaveBeenLastCalledWith("toggleView", DASHBOARD);
    expect(button.attributes("aria-label")).toBe("Switch to favorites view");

    emitSpy.mockRestore();
    wrapper.destroy();
  });
});
