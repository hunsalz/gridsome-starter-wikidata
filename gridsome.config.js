// This is where project configuration and plugin options are located.
// Learn more: https://gridsome.org/docs/config

// Changes here requires a server restart.
// To restart press CTRL + C in terminal and run `gridsome develop`

module.exports = {
  siteName: "Gridsome Starter",
  siteDescription: "Gridsome Starter Wikidata",
  siteUrl: process.env.SITE_URL,
  pathPrefix: process.env.PATH_PREFIX,

  // Sharp resizes images without the legacy imagemin executable downloads.
  images: { compress: false },

  icon: {
    favicon: {
      src: "./src/assets/images/favicon.png",
      sizes: [16, 32, 96],
    },
    touchicon: {
      src: "./src/assets/images/favicon.png",
      sizes: [76, 152, 120, 167],
      precomposed: true,
    },
  },

  templates: {
    Painting: "/:item",
  },

  plugins: [
    {
      use: "@gridsome/source-filesystem",
      options: {
        baseDir: "./content",
        path: "*.*",
      },
    },
    process.env.WIKIDATA_FIXTURE !== "1" && !process.env.WIKIDATA_SNAPSHOT_DIR && {
      use: "gridsome-source-wikidata",
      options: {
        url: "https://query.wikidata.org/sparql",
        sparql: `SELECT DISTINCT ?item ?paintingLabel (MIN(?images) AS ?image) (MIN(?dates) AS ?date) (MIN(?locationLabels) AS ?locationLabel) (GROUP_CONCAT(DISTINCT ?materialLabel; SEPARATOR = ", ") AS ?materials) (GROUP_CONCAT(DISTINCT ?depictLabel; SEPARATOR = ", ") AS ?depicts) WHERE {
          ?painting wdt:P170 wd:Q762;
            wdt:P18 ?images;
            wdt:P571 ?dates.
          FILTER EXISTS { ?painting wdt:P31/wdt:P279* wd:Q3305213. }
          OPTIONAL { ?painting wdt:P276 ?locations. }
          OPTIONAL { ?painting wdt:P186 ?material. }
          OPTIONAL { ?painting wdt:P180 ?depict. }
          BIND(REPLACE(STR(?painting), "^.*/", "") AS ?item)
          SERVICE wikibase:label {
            bd:serviceParam wikibase:language "[AUTO_LANGUAGE],en".
            ?painting rdfs:label ?paintingLabel.
            ?locations rdfs:label ?locationLabels.
            ?material rdfs:label ?materialLabel.
            ?depict rdfs:label ?depictLabel.
          }
        }
        GROUP BY ?item ?painting ?paintingLabel
        ORDER BY (?date)`,
        typeName: "Painting",
        baseDir: "/content/images/",
        cacheEnabled: true,
        ttl: 7 * 24 * 60 * 60 * 1000, // 7 days (longer cache to reduce API calls)
        maxFileSize: 150 * 1024 * 1024, // 150 MB (increased from default 100 MB to handle large images)
        verbose: true,
      },
    },
    {
      use: "gridsome-plugin-pwa",
      options: {
        // Service Worker Options
        disableServiceWorker: false,
        serviceWorkerPath: "service-worker.js",
        cachedFileTypes: "js,json,css,html,png,jpg,jpeg,svg,gif",
        disableTemplatedUrls: false,

        // Manifest Options (https://developer.mozilla.org/en-US/docs/Web/Manifest)
        // manifestPath should be relative - plugin handles pathPrefix automatically
        manifestPath: "manifest.json",
        title: "Gridsome Starter Wikidata",
        startUrl: (process.env.SITE_URL || "http://localhost:8080") + (process.env.PATH_PREFIX || "") + "/",
        display: "standalone",
        statusBarStyle: "default",
        themeColor: "#666600",
        backgroundColor: "#ffffff",
        icon: "./src/assets/images/website-icon.png",
        shortName: "Starter",
        description: "Gridsome Starter Wikidata",
        categories: ["template", "education"],
        lang: "en-US",
        dir: "auto",
        maskableIcon: true,

        // Microsoft Windows Meta Tags
        msTileColor: "#666600",

        // Apple MacOS Meta Tags
        appleMaskIcon: "./src/assets/images/favicon.png",
        appleMaskIconColor: "#666600",
      },
    },
    {
      use: "@gridsome/plugin-sitemap",
    },
  ].filter(Boolean),

  transformers: {
    // add markdown support to all file-system sources
    remark: {
      externalLinksTarget: "_blank",
      externalLinksRel: ["nofollow", "noopener", "noreferrer"],
      anchorClassName: "icon icon-link",
    },
  },
};
