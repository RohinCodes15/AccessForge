import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const CSS = readFileSync("src/styles/tokens.css", "utf8");
const COLORS = new Map(
  [...CSS.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex]),
);
/** WCAG 2.2: 1.4.3 for text, 1.4.11 for the edges of controls. */
const TEXT_RATIO = 4.5;
const EDGE_RATIO = 3;

const BACKGROUNDS = ["canvas", "abyss", "surface", "raised"];
const WITH_SOFT_FILL = ["success", "blocked", "warning", "modeled"];
const TEXT = [
  "ink",
  "muted",
  "accent",
  ...WITH_SOFT_FILL,
  ...[...COLORS.keys()].filter((name) => /^(source|place)-/.test(name)),
];
const SEVERITIES = [...COLORS.keys()].filter((name) => /^severity-\d$/.test(name));

function luminance(name: string): number {
  const hex = COLORS.get(name);
  if (!hex) throw new Error(`No colour token named ${name}`);
  const [red, green, blue] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((share) => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe("colour tokens", () => {
  test.each(TEXT.flatMap((text) => BACKGROUNDS.map((background) => [text, background])))(
    "%s reads on %s",
    (text, background) => {
      expect(contrast(text, background)).toBeGreaterThanOrEqual(TEXT_RATIO);
    },
  );

  test.each([
    ...WITH_SOFT_FILL.flatMap((tone) => [
      [tone, `${tone}-soft`],
      ["ink", `${tone}-soft`],
    ]),
    ...SEVERITIES.map((severity) => ["on-severity", severity]),
    ["on-lamp", "lamp"],
    ["on-lamp", "lamp-hot"],
    ["accent", "lamp-soft"],
  ])("%s reads on %s", (text, fill) => {
    expect(contrast(text, fill)).toBeGreaterThanOrEqual(TEXT_RATIO);
  });

  test.each([
    ...BACKGROUNDS.map((background) => ["control", background]),
    ...SEVERITIES.flatMap((severity) => BACKGROUNDS.map((background) => [severity, background])),
  ])("%s stands out on %s", (part, background) => {
    expect(contrast(part, background)).toBeGreaterThanOrEqual(EDGE_RATIO);
  });
});
