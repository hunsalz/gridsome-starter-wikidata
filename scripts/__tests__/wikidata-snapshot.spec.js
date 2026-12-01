import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadSnapshot } from "../wikidata-snapshot";

describe("Wikidata snapshot validation", () => {
  let directory;
  let image;
  const painting = {
    id: "Q1",
    item: "Q1",
    paintingLabel: "Fixture painting",
    date: "1503-01-01",
    image: "Q1.png"
  };

  function writeSnapshot(paintings) {
    fs.writeFileSync(
      path.join(directory, "paintings.json"),
      JSON.stringify({ version: 1, paintings })
    );
  }

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "wikidata-snapshot-"));
    image = path.join(directory, "images", "Q1.png");
    fs.mkdirSync(path.dirname(image));
    fs.copyFileSync(path.resolve("src/assets/images/website-icon.png"), image);
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it("uses the image for the item's canonical ID", () => {
    writeSnapshot([painting]);
    expect(loadSnapshot(directory)).toEqual([{ ...painting, image }]);
  });

  it("rejects duplicate items", () => {
    writeSnapshot([painting, painting]);
    expect(() => loadSnapshot(directory)).toThrow(/duplicate painting/);
  });

  it("rejects an image assigned to the wrong item", () => {
    writeSnapshot([{ ...painting, image: "Q2.png" }]);
    expect(() => loadSnapshot(directory)).toThrow(/Invalid or duplicate/);
  });

  it("rejects a missing image", () => {
    writeSnapshot([painting]);
    fs.unlinkSync(image);
    expect(() => loadSnapshot(directory)).toThrow();
  });
});
