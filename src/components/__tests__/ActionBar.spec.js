import { mount } from "@vue/test-utils";
import ActionBar from "../ActionBar.vue";
import Vue from "vue";
import FileSaver from "file-saver";

jest.mock("file-saver", () => ({
  __esModule: true,
  default: { saveAs: jest.fn() }
}));

// Mock Gridsome's g-link component globally
Vue.component("g-link", { template: "<a><slot /></a>" });

describe("ActionBar", () => {
  const mockPainting = {
    path: "/Q12345",
    paintingLabel: "Test Painting",
    image: "https://example.com/image.jpg",
    cover_image: "https://example.com/cover.jpg"
  };

  it("renders all action buttons", () => {
    const wrapper = mount(ActionBar, {
      propsData: {
        painting: mockPainting
      },
      stubs: {
        "g-link": true
      }
    });

    const buttons = wrapper.findAll("button");
    expect(buttons.length).toBe(2); // Favorite and download buttons
    // g-link component exists (stubbed)
    expect(wrapper.find("g-link-stub").exists()).toBe(true); // Wikidata link
  });

  it("gets correct Wikidata link", () => {
    const wrapper = mount(ActionBar, {
      propsData: {
        painting: mockPainting
      }
    });

    expect(wrapper.vm.getWikidataLink).toBe(
      "https://www.wikidata.org/wiki/Q12345"
    );
  });

  it("emits a favorite toggle and renders the state supplied by its parent", async () => {
    const wrapper = mount(ActionBar, {
      propsData: { painting: mockPainting, isFavorite: true }
    });
    const button = wrapper.find('[aria-label="Toggle favorite"]');

    expect(button.attributes("aria-pressed")).toBe("true");
    await button.trigger("click");
    expect(wrapper.emitted("toggle-favorite")).toHaveLength(1);
    expect(button.attributes("aria-pressed")).toBe("true");

    await wrapper.setProps({ isFavorite: false });
    expect(button.attributes("aria-pressed")).toBe("false");
  });

  it("downloads Gridsome image objects from the current host and path prefix", async () => {
    const src = "/gridsome-starter-wikidata/assets/static/portrait.png";
    const wrapper = mount(ActionBar, {
      propsData: { painting: { ...mockPainting, image: { src } } }
    });

    await wrapper.vm.download();

    expect(FileSaver.saveAs).toHaveBeenCalledWith(
      window.location.origin + src,
      "portrait.png"
    );
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    wrapper.destroy();
  });

  it("shows error message when image is not available", async () => {
    const wrapper = mount(ActionBar, {
      propsData: {
        painting: {
          ...mockPainting,
          image: null,
          cover_image: null
        }
      }
    });

    const downloadButton = wrapper.findAll("button").at(1);
    downloadButton.trigger("click");
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.errorMessage).toBe("Image not available for download");
    expect(wrapper.find(".action-bar__error").exists()).toBe(true);
  });

  it("has proper accessibility attributes", () => {
    const wrapper = mount(ActionBar, {
      propsData: {
        painting: mockPainting
      }
    });

    const buttons = wrapper.findAll("button");
    expect(buttons.length).toBeGreaterThan(0);
    for (let i = 0; i < buttons.length; i++) {
      const button = buttons.at(i);
      expect(button.attributes("aria-label")).toBeTruthy();
      expect(button.attributes("role")).toBe("button");
    }
  });
});
