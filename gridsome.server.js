const path = require("node:path");
const { loadSnapshot } = require("./scripts/wikidata-snapshot");

module.exports = function (api) {
  const snapshot = process.env.WIKIDATA_SNAPSHOT_DIR;
  const fixture = process.env.WIKIDATA_FIXTURE === "1";
  if (fixture && snapshot) {
    throw new Error("Choose either WIKIDATA_FIXTURE or WIKIDATA_SNAPSHOT_DIR.");
  }
  api.createSchema(({ addSchemaTypes }) => {
    addSchemaTypes(`
      type Painting implements Node @infer {
        locationLabel: String
        materials: String
        depicts: String
      }
    `);
  });

  if (!fixture && !snapshot) {
    return;
  }

  api.loadSource(({ addCollection }) => {
    const paintings = addCollection({ typeName: "Painting" });
    const data = fixture
      ? require("./scripts/fixtures/paintings.json").map(painting => ({
          ...painting,
          image: path.resolve(__dirname, painting.image)
        }))
      : loadSnapshot(snapshot);
    for (const painting of data) {
      paintings.addNode(painting);
    }
  });
};
