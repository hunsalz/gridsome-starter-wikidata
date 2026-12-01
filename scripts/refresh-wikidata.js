const fs = require("node:fs/promises");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const sharp = require(
  require.resolve("sharp", {
    paths: [require.resolve("gridsome/package.json")]
  })
);
const { loadSnapshot } = require("./wikidata-snapshot");

const userAgent =
  "GridsomeWikidataSnapshot/1.0 (https://github.com/hunsalz/gridsome-starter-wikidata)";

async function request(url, accept) {
  const requestPath = url.origin + url.pathname;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      headers: { Accept: accept, "User-Agent": userAgent },
      signal: AbortSignal.timeout(90_000)
    });
    if (response.ok) {
      return response;
    }

    const retryAfter = response.headers.get("retry-after");
    await response.body?.cancel();
    const wait = retryAfter
      ? /^\d+$/.test(retryAfter)
        ? Number(retryAfter) * 1000
        : Date.parse(retryAfter) - Date.now()
      : 30_000 * (attempt + 1);
    if (
      ![429, 502, 503, 504].includes(response.status) ||
      attempt >= 2 ||
      !Number.isFinite(wait) ||
      wait > 120_000
    ) {
      throw new Error(`HTTP ${response.status} for ${requestPath}`);
    }

    console.warn(
      `HTTP ${response.status}; waiting before retrying ${requestPath}`
    );
    await delay(Math.max(wait, 1000));
  }
}

async function downloadImage(source, maxFileSize) {
  const url = new URL(source);
  if (
    url.hostname !== "commons.wikimedia.org" ||
    !url.pathname.startsWith("/wiki/Special:FilePath/")
  ) {
    throw new Error(`Unexpected Wikimedia image URL: ${url}`);
  }
  url.protocol = "https:";
  url.searchParams.set("width", "1280");
  const response = await request(url, "image/*");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxFileSize) {
      throw new Error(`Image exceeds ${maxFileSize} bytes: ${url}`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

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
  try {
    const { sparql, maxFileSize } = plugin.options;
    const endpoint = new URL(plugin.options.url);
    endpoint.searchParams.set("query", sparql);
    console.log("Fetching Wikidata ...");
    const response = await request(endpoint, "application/sparql-results+json");
    const { results } = await response.json();
    const items = new Set();
    const paintings = [];
    const images = path.join(destination, "images");
    await fs.mkdir(images);
    for (const binding of results.bindings) {
      const row = Object.fromEntries(
        Object.entries(binding).map(([field, term]) => [field, term.value])
      );
      const {
        item,
        image,
        paintingLabel,
        date,
        locationLabel,
        materials,
        depicts
      } = row;
      if (
        typeof item !== "string" ||
        !/^Q[1-9]\d*$/.test(item) ||
        items.has(item)
      ) {
        throw new Error(`Invalid or duplicate Wikidata item: ${item}`);
      }
      items.add(item);
      await delay(1000);
      console.log(`Downloading image for ${item}`);
      const bytes = await downloadImage(image, maxFileSize);
      const { format } = await sharp(bytes).metadata();
      if (!["jpeg", "png", "webp", "gif"].includes(format)) {
        throw new Error(`Unsupported image format for ${item}: ${format}`);
      }
      const name = `${item}.${format}`;
      await fs.writeFile(path.join(images, name), bytes, { flag: "wx" });
      paintings.push({
        id: item,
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
  }
}

refresh(process.argv[2]).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
