import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import manifest from "../app/manifest";
import { ICON_VERSION } from "./iconVersion";

// iPhones take the home-screen icon from the manifest; if they can't use what's listed
// they show a letter instead of the logo. These checks guard the icon list.
describe("web app manifest", () => {
  it("opens on the Fitness tab", () => {
    expect(manifest().start_url).toBe("/workouts");
  });
});

describe("web app manifest icons", () => {
  const icons = manifest().icons ?? [];

  it("lists only PNG files", () => {
    for (const icon of icons) {
      expect(icon.type).toBe("image/png");
      expect(icon.src).toMatch(/\.png\?v=/);
    }
  });

  it("starts with the 180x180 iPhone icon and also has 192 and 512", () => {
    expect(icons[0]).toMatchObject({ src: `/apple-touch-icon.png?v=${ICON_VERSION}`, sizes: "180x180" });
    expect(icons.map((icon) => icon.sizes)).toEqual(["180x180", "192x192", "512x512"]);
  });

  it("versions every icon so phones fetch a fresh copy", () => {
    for (const icon of icons) expect(icon.src).toContain(`?v=${ICON_VERSION}`);
  });
});

// The red, green and blue of a PNG's top-left pixel (the icon's background). The first
// pixel of the first row is stored as is, so no image library is needed to read it.
function cornerColor(file: string): number[] {
  const png = readFileSync(file);
  const data: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") data.push(png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  return [...inflateSync(Buffer.concat(data)).subarray(1, 4)]; // byte 0 is the row's filter type
}

// In dark mode an iPhone turns a white icon background black but leaves the line alone,
// so the background has to be black already for the line to stay visible.
describe("icon files", () => {
  it.each(["apple-touch-icon", "apple-touch-icon-precomposed", "icon-192", "icon-512"])("%s has a black background", (name) => {
    expect(cornerColor(`public/${name}.png`)).toEqual([0, 0, 0]);
  });
});
