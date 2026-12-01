import { createLocalVue, mount } from "@vue/test-utils";
import Layout from "../../layouts/Default.vue";
import Index from "../../pages/Index.vue";

const storageKey = "gridsome-wikidata-favorites";

describe("gallery", () => {
  let wrapper;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    wrapper?.destroy();
    wrapper = null;
  });

  async function mountGallery(
    paintings = ["Q1", "Q2"].map(item => ({ item }))
  ) {
    const localVue = createLocalVue();
    localVue.component("Layout", Layout);
    localVue.prototype.$eventBus = new localVue();

    wrapper = mount(Index, {
      localVue,
      mocks: {
        $page: {
          paintings: {
            edges: paintings.map(painting => ({
              node: Object.freeze({
                id: painting.item,
                path: `/${painting.item.toLowerCase()}/`,
                paintingLabel: painting.item,
                ...painting
              })
            }))
          }
        }
      },
      stubs: { "g-link": true, "g-image": true }
    });

    // Let the cards' lazy ActionBar import resolve before interacting with it.
    await new Promise(resolve => setTimeout(resolve, 0));
    await wrapper.vm.$nextTick();
  }

  function favoriteButtons() {
    return wrapper.findAll('[aria-label="Toggle favorite"]');
  }

  function favoriteStates() {
    return favoriteButtons().wrappers.map(button =>
      button.attributes("aria-pressed")
    );
  }

  it("restores validated IDs and keeps the hearts in sync when cards reappear", async () => {
    localStorage.setItem(
      storageKey,
      JSON.stringify(["q2/", "q2", "invalid", null, 2])
    );

    await mountGallery();
    expect(favoriteStates()).toEqual(["false", "true"]);

    await wrapper.find(".toggle-view").trigger("click");
    expect(favoriteStates()).toEqual(["true"]);

    await wrapper.find(".toggle-view").trigger("click");
    expect(favoriteStates()).toEqual(["false", "true"]);

    await favoriteButtons().at(0).trigger("click");
    expect(JSON.parse(localStorage.getItem(storageKey))).toEqual(["Q2", "Q1"]);

    wrapper.destroy();
    await mountGallery();
    expect(favoriteStates()).toEqual(["true", "true"]);
  });

  it("returns to the gallery and persists removal of the final favorite", async () => {
    localStorage.setItem(storageKey, JSON.stringify(["Q2"]));
    await mountGallery();

    await wrapper.find(".toggle-view").trigger("click");
    await favoriteButtons().at(0).trigger("click");

    expect(favoriteStates()).toEqual(["false", "false"]);
    expect(wrapper.find(".toggle-view").exists()).toBe(false);
    expect(JSON.parse(localStorage.getItem(storageKey))).toEqual([]);
  });

  it("ignores a saved value with the wrong shape", async () => {
    localStorage.setItem(storageKey, JSON.stringify({ 0: "Q2", length: 1 }));

    await mountGallery();
    expect(favoriteStates()).toEqual(["false", "false"]);
    expect(wrapper.find(".toggle-view").exists()).toBe(false);
  });

  it("normalizes tags without mutating GraphQL data and filters by all selected tags", async () => {
    await mountGallery([
      {
        item: "Q1",
        year: "1503",
        locationLabel: " Louvre ",
        depicts: " Portrait, Louvre, , Portrait "
      },
      { item: "Q2", locationLabel: null, depicts: "Portrait, Landscape" },
      { item: "Q3", depicts: null }
    ]);

    const firstCard = wrapper.find(".painting-grid .card-layout");
    expect(
      firstCard
        .findAll(".tag-filter button")
        .wrappers.map(button => button.attributes("aria-label"))
    ).toEqual(["Filter by 1503", "Filter by Louvre", "Filter by Portrait"]);

    const cardTitles = () =>
      wrapper
        .findAll(".card-layout__title")
        .wrappers.map(title => title.text());

    expect(cardTitles()).toEqual(["Q1", "Q2", "Q3"]);
    await firstCard.find('[aria-label="Filter by Portrait"]').trigger("click");
    expect(cardTitles()).toEqual(["Q1", "Q2"]);
    await firstCard.find('[aria-label="Filter by Louvre"]').trigger("click");
    expect(cardTitles()).toEqual(["Q1"]);
    await wrapper
      .find('.index-content > .tag-filter [aria-label="Remove filter Louvre"]')
      .trigger("click");
    expect(cardTitles()).toEqual(["Q1", "Q2"]);
  });
});
