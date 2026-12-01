const fs = require("node:fs/promises");
const { COPYFILE_EXCL } = require("node:fs").constants;
const path = require("node:path");
const Source = require("gridsome-source-wikidata");
const sharp = require(
  require.resolve("sharp", {
    paths: [require.resolve("gridsome/package.json")]
  })
);
const { loadSnapshot } = require("./wikidata-snapshot");

async function refresh(output) {
  if (!output) {
    throw new Error(
      "Usage: node scripts/refresh-wikidata.js <new snapshot directory>"
    );
  }
  const plugin = require("../gridsome.config").plugins.find(
    ({ use }) => use === "gridsome-source-wikidata"
  );
  if (!plugin) {
    throw new Error(
      "Run the refresh without WIKIDATA_FIXTURE or WIKIDATA_SNAPSHOT_DIR."
    );
  }

  const destination = path.resolve(output);
  await fs.mkdir(destination);
  let downloads;
  try {
    await fs.mkdir("content", { recursive: true });
    downloads = await fs.mkdtemp(path.join("content", ".wikidata-download-"));
    const raw = [];
    let loadSource;
    new Source(
      {
        loadSource(callback) {
          loadSource = callback;
        }
      },
      { ...plugin.options, baseDir: downloads, cacheEnabled: false }
    );
    await loadSource({
      addCollection: () => ({ addNode: node => raw.push(node) })
    });

    const paintings = [];
    const images = path.join(destination, "images");
    await fs.mkdir(images);
    for (const {
      id,
      item,
      paintingLabel,
      date,
      locationLabel,
      materials,
      depicts,
      image
    } of raw) {
      if (
        id !== item ||
        typeof item !== "string" ||
        !/^Q[1-9]\d*$/.test(item)
      ) {
        throw new Error(`Invalid Wikidata item: ${item}`);
      }
      if (
        typeof image !== "string" ||
        path.dirname(image) !== path.resolve(downloads)
      ) {
        throw new Error(`Missing downloaded image for ${item}`);
      }
      const { format } = await sharp(image).metadata();
      if (!["jpeg", "png", "webp", "gif"].includes(format)) {
        throw new Error(`Unsupported image format for ${item}: ${format}`);
      }
      const name = `${item}.${format}`;
      await fs.copyFile(image, path.join(images, name), COPYFILE_EXCL);
      paintings.push({
        id,
        item,
        paintingLabel,
        date,
        locationLabel,
        materials,
        depicts,
        image: name
      });
    }
    await fs.writeFile(
      path.join(destination, "paintings.json"),
      JSON.stringify({ version: 1, paintings }, null, 2) + "\n"
    );
    loadSnapshot(destination);
  } catch (error) {
    await fs.rm(destination, { recursive: true, force: true });
    throw error;
  } finally {
    if (downloads) {
      await fs.rm(downloads, { recursive: true, force: true });
    }
  }
}

refresh(process.argv[2]).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
