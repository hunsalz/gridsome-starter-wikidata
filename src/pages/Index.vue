<template>
  <Layout :show-back-link="false" :toggle-view="showToggleView()">
    <div class="index-content">
      <TagCloud v-if="filter.length > 0" :event="removeTag()" :tags="filter" />
      <div v-if="visiblePaintings.length === 0" class="empty-state">
        <div class="empty-state__content">
          <h2 class="empty-state__title">
            <span v-if="view === FAVORITES">No favorites yet</span>
            <span v-else-if="filter.length > 0"
              >No paintings match your filters</span
            >
            <span v-else>No paintings available</span>
          </h2>
          <p class="empty-state__message">
            <span v-if="view === FAVORITES"
              >Start adding paintings to your favorites to see them here.</span
            >
            <span v-else-if="filter.length > 0"
              >Try removing some tags to see more paintings.</span
            >
            <span v-else>There are currently no paintings to display.</span>
          </p>
          <button
            v-if="filter.length > 0"
            aria-label="Clear all filters"
            class="empty-state__button"
            @click="clearFilters"
          >
            Clear Filters
          </button>
        </div>
      </div>
      <div v-else class="painting-grid">
        <CardLayout
          v-for="(painting, index) in visiblePaintings"
          :key="painting.id"
          :painting="painting"
          :is-favorite="favorites.includes(painting.item)"
          :is-first-card="index === 0"
          @toggle-favorite="onChangeFavorite(painting.item)"
        />
      </div>
    </div>
  </Layout>
</template>

<page-query>
query {
  metadata {
    siteName
    siteDescription
  }
  paintings: allPainting(sortBy: "date", order: ASC) {
    edges {
      node {
        id
        item
        path
        paintingLabel
        image
        cover_image: image (width: 770, height: 380, blur: 10, quality: 85)
        year: date (format: "YYYY")
        locationLabel
        materials
        depicts
      }
    }
  }
}
</page-query>

<script>
import { ADD_TAG, REMOVE_TAG, TOGGLE_VIEW } from "~/components/js/Event.js";
import { DASHBOARD, FAVORITES } from "~/components/js/View.js";
import { isClient } from "~/utils/client.js";

import CardLayout from "~/components/CardLayout.vue";
import TagCloud from "~/components/TagCloud.vue";
import {
  validateSiteUrl,
  validatePathPrefix,
  resolveImageUrl,
  sanitizeMetaContent
} from "~/utils/security.js";

const FAVORITES_STORAGE_KEY = "gridsome-wikidata-favorites";
const WIKIDATA_ITEM_ID = /^Q[1-9]\d*$/;

export default {
  components: {
    CardLayout,
    TagCloud
  },
  data() {
    return {
      view: DASHBOARD,
      filter: [],
      favorites: []
    };
  },
  metaInfo() {
    const siteName =
      sanitizeMetaContent(
        this.$page.metadata?.siteName || "Gridsome Starter Wikidata"
      ) || "Gridsome Starter Wikidata";
    const siteDescription =
      sanitizeMetaContent(
        this.$page.metadata?.siteDescription ||
          "A Gridsome starter showcasing Wikidata integration"
      ) || "A Gridsome starter showcasing Wikidata integration";
    const siteUrl = validateSiteUrl(process.env.GRIDSOME_SITE_URL);
    const pathPrefix = validatePathPrefix(process.env.GRIDSOME_PATH_PREFIX);
    const url = `${siteUrl}${pathPrefix}/`;

    const cover = this.$page.paintings?.edges?.[0]?.node.cover_image;
    const image = resolveImageUrl(cover, url);
    const linkTags = [];
    if (image) {
      linkTags.push({ rel: "preload", as: "image", href: image });
    }
    // Preconnect to Wikidata for faster external link loading
    const wikidataUrl = new URL("https://www.wikidata.org").href;
    linkTags.push({
      rel: "preconnect",
      href: wikidataUrl,
      crossorigin: "anonymous"
    });

    return {
      title: siteName,
      link: linkTags,
      meta: [
        {
          name: "description",
          content: siteDescription
        },
        // Open Graph meta tags
        {
          property: "og:title",
          content: siteName
        },
        {
          property: "og:description",
          content: siteDescription
        },
        {
          property: "og:type",
          content: "website"
        },
        {
          property: "og:url",
          content: url
        },
        // Twitter Card meta tags
        {
          name: "twitter:card",
          content: "summary"
        },
        {
          name: "twitter:title",
          content: siteName
        },
        {
          name: "twitter:description",
          content: siteDescription
        }
      ]
    };
  },
  created() {
    // subscribe to event bus
    this.$eventBus.$on(ADD_TAG, this.onAddTag);
    this.$eventBus.$on(REMOVE_TAG, this.onRemoveTag);
    this.$eventBus.$on(TOGGLE_VIEW, this.onToggleView);
  },
  mounted() {
    if (isClient()) {
      try {
        const saved = JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY));
        if (Array.isArray(saved)) {
          // Older versions saved the detail path with its leading slash removed.
          const items = saved
            .filter(item => typeof item === "string")
            .map(item => item.replace(/\/$/, "").toUpperCase())
            .filter(item => WIKIDATA_ITEM_ID.test(item));
          this.favorites = [...new Set(items)];
        }
      } catch (error) {
        console.warn("Failed to restore favorites from localStorage:", error);
      }
    }
  },
  beforeDestroy() {
    // Unsubscribe from component-specific event bus listeners (not global)
    this.$eventBus.$off(ADD_TAG, this.onAddTag);
    this.$eventBus.$off(REMOVE_TAG, this.onRemoveTag);
    this.$eventBus.$off(TOGGLE_VIEW, this.onToggleView);
  },
  computed: {
    paintings() {
      const edges = this.$page.paintings?.edges ?? [];
      return edges.map(({ node }) => {
        const tags = [
          node.year,
          node.locationLabel,
          ...(node.depicts ?? "").split(",")
        ]
          .filter(tag => typeof tag === "string")
          .map(tag => tag.trim())
          .filter(Boolean);

        return { ...node, tags: [...new Set(tags)] };
      });
    },
    visiblePaintings() {
      if (this.view === FAVORITES) {
        return this.paintings.filter(painting =>
          this.favorites.includes(painting.item)
        );
      }

      return this.paintings.filter(painting =>
        this.filter.every(tag => painting.tags.includes(tag))
      );
    }
  },
  methods: {
    /**
     * Clears all active filters
     */
    clearFilters() {
      this.filter = [];
    },
    /**
     * Adds a tag to the filter list, keeping it duplicate-free
     * @param {string} tag - The tag to add to the filter
     */
    onAddTag(tag) {
      if (!this.filter.includes(tag)) {
        this.filter.push(tag);
      }
    },
    /**
     * Removes a tag from the filter list
     * @param {string} tag - The tag to remove from the filter
     */
    onRemoveTag(tag) {
      this.filter = this.filter.filter(activeTag => activeTag !== tag);
    },
    /**
     * Handles favorite toggle events
     * @param {string} item - The painting item ID to toggle as favorite
     */
    onChangeFavorite(item) {
      if (typeof item !== "string" || !WIKIDATA_ITEM_ID.test(item)) {
        return;
      }

      const index = this.favorites.indexOf(item);
      if (index !== -1) {
        this.favorites.splice(index, 1);
        // toggle view to 'dashboard' as soon as last favorite item is removed
        if (this.favorites.length === 0) {
          this.view = DASHBOARD;
        }
      } else {
        this.favorites.push(item);
      }
      // Persist favorites to localStorage
      if (isClient()) {
        try {
          localStorage.setItem(
            FAVORITES_STORAGE_KEY,
            JSON.stringify(this.favorites)
          );
        } catch (error) {
          console.warn("Failed to save favorites to localStorage:", error);
        }
      }
    },
    /**
     * Sets the current view (dashboard or favorites)
     * @param {string} view - The view to set (DASHBOARD or FAVORITES)
     */
    onToggleView(view) {
      this.view = view;
    },
    /**
     * Determines if the toggle view button should be visible
     * @returns {boolean} True if favorites exist, false otherwise
     */
    showToggleView() {
      return this.favorites.length > 0;
    },
    /**
     * Returns the REMOVE_TAG event constant for tag cloud
     * @returns {string} The REMOVE_TAG event constant
     */
    removeTag() {
      return REMOVE_TAG;
    }
  }
};
</script>

<style lang="scss">
.index-content {
  width: 100%;
  max-width: var(--grid-max-width);
  margin: 0 auto; // Perfect centering
  padding: var(--grid-padding-mobile) var(--grid-padding-mobile) 0;
  box-sizing: border-box;
  overflow-x: hidden; // Prevent horizontal overflow

  @media (min-width: 768px) {
    padding: var(--grid-padding-tablet) var(--grid-padding-tablet) 0;
  }

  @media (min-width: 1200px) {
    padding: var(--grid-padding-desktop) var(--grid-padding-desktop) 0;
  }
}

.painting-grid {
  display: grid;
  gap: var(--grid-gap);
  grid-template-columns: minmax(0, 1fr);

  @media (min-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (min-width: 1200px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (min-width: 1600px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: var(--empty-state-min-height);
  padding: var(--empty-state-padding) 1em;

  &__content {
    text-align: center;
    max-width: 500px;
  }

  &__title {
    font-size: 1.5rem;
    margin-bottom: 1em;
    color: var(--title-color);
  }

  &__message {
    font-size: 1rem;
    color: var(--body-color);
    margin-bottom: 2em;
    line-height: 1.6;
  }

  &__button {
    padding: 0.75em 1.5em;
    background-color: var(--link-color);
    color: white;
    border: none;
    border-radius: var(--radius);
    font-size: 1rem;
    cursor: pointer;
    transition: opacity 0.3s;

    &:hover {
      opacity: 0.9;
    }

    &:focus {
      outline: 2px solid var(--link-color);
      outline-offset: 2px;
    }
  }
}
</style>
