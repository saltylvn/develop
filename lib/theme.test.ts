import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The colors are read from the real stylesheet, so changing one to something hard to read fails here.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const [lightCss, darkCss] = css.split("@media (prefers-color-scheme: dark)");

type Rgb = number[];
const find = (theme: string, name: string) => theme.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`))?.[1];
/** A token's color. Dark mode only lists what changes, so it falls back to the light value. */
function token(mode: "light" | "dark", name: string): Rgb {
  const hex = (mode === "dark" ? find(darkCss, name) : undefined) ?? find(lightCss, name);
  if (!hex) throw new Error(`--${name} not found`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// Tiles and logged sets sit on a 15% wash of the color over a card.
const wash = (fill: Rgb, under: Rgb) => fill.map((v, i) => v * 0.15 + under[i] * 0.85);

const cases = (["light", "dark"] as const).flatMap((mode) => (["now", "accent"] as const).map((name) => [mode, name] as const));

describe("the two accent colors are readable (WCAG AA)", () => {
  it.each(cases)("%s: --%s", (mode, name) => {
    const fill = token(mode, name);
    const ink = token(mode, `${name}-ink`);
    const card = token(mode, "card");
    for (const surface of [token(mode, "background"), card, token(mode, "card-2"), wash(fill, card)]) {
      expect(contrast(ink, surface)).toBeGreaterThanOrEqual(4.5); // text in the color
    }
    expect(contrast(token(mode, `on-${name}`), fill)).toBeGreaterThanOrEqual(4.5); // text on a fill
    expect(contrast(fill, card)).toBeGreaterThanOrEqual(3); // rings, bars and chart lines
  });

  it.each(["light", "dark"] as const)("%s: text and quiet text", (mode) => {
    for (const surface of ["background", "card", "card-2"]) {
      expect(contrast(token(mode, "foreground"), token(mode, surface))).toBeGreaterThanOrEqual(7);
      expect(contrast(token(mode, "muted"), token(mode, surface))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(token(mode, "on-primary"), token(mode, "primary"))).toBeGreaterThanOrEqual(7); // main buttons
  });
});

describe("dark mode matches Atlas", () => {
  it.each([
    ["background", "#141414"],
    ["card", "#1a1a1a"],
    ["card-2", "#232323"],
    ["border", "#2a2a2a"],
    ["border-strong", "#3a3a3a"],
    ["foreground", "#ededed"],
    ["muted", "#a1a1a1"],
  ])("--%s is %s", (name, hex) => {
    expect(find(darkCss, name)).toBe(hex);
  });
});
