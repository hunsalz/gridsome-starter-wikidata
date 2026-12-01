const fs = require("node:fs");
const path = require("node:path");

const imageName = /^Q[1-9]\d*\.(?:jpeg|png|webp|gif)$/;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function requireFile(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error(`Expected a non-empty file at ${file}`);
  }
}

function loadSnapshot(directory) {
  const { version, paintings } = readJson(
    path.join(directory, "paintings.json")
  );
  if (version !== 1 || !Array.isArray(paintings) || !paintings.length) {
    throw new Error("Expected a non-empty Wikidata snapshot with version 1.");
  }

  const items = new Set();
  return paintings.map(painting => {
    const { id, item, paintingLabel, date, image } = painting;
    if (
      id !== item ||
      !/^Q[1-9]\d*$/.test(item) ||
      items.has(item) ||
      typeof paintingLabel !== "string" ||
      !paintingLabel.trim() ||
      typeof date !== "string" ||
      !Number.isFinite(Date.parse(date)) ||
      typeof image !== "string" ||
      !imageName.test(image) ||
      path.basename(image, path.extname(image)) !== item
    ) {
      throw new Error(`Invalid or duplicate painting in snapshot: ${item}`);
    }

    items.add(item);
    const imagePath = path.resolve(directory, "images", image);
    requireFile(imagePath);
    return { ...painting, image: imagePath };
  });
}

function verifyBuild(directory, output = "dist") {
  const paintings = loadSnapshot(directory);
  const pageData = path.join(output, "assets", "data");
  const gallery = readJson(path.join(pageData, "index.json")).data.paintings
    .edges;
  if (gallery.length !== paintings.length) {
    throw new Error(
      "The generated gallery does not contain every snapshot painting."
    );
  }

  for (const painting of paintings) {
    const route = painting.item.toLowerCase();
    requireFile(path.join(output, route, "index.html"));
    const detail = readJson(path.join(pageData, route, "index.json")).data
      .painting;
    if (detail?.id !== painting.id || !detail.image?.src) {
      throw new Error(`Generated detail or image missing for ${painting.item}`);
    }
    const pathname = new URL(detail.image.src, "https://snapshot.invalid")
      .pathname;
    const filename = path.posix.basename(pathname);
    if (
      !pathname.includes("/assets/static/") ||
      !filename.startsWith(painting.item + ".")
    ) {
      throw new Error(
        `Unexpected generated image for ${painting.item}: ${pathname}`
      );
    }
    requireFile(path.join(output, "assets", "static", filename));
  }
  console.log(
    `Verified ${paintings.length} snapshot paintings and generated images.`
  );
}

module.exports = { loadSnapshot };

if (require.main === module) {
  verifyBuild(process.argv[2]);
}
