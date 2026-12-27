import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { REACH_COLOR, REACH_EDGE_COLOR } from "@/components/barriers/map-interactions";
import { STEPS_COLOR, WALKWAY_COLOR } from "@/components/barriers/map-flyover";
import { nightPaint } from "@/components/barriers/map-night";
import { STAGE_COLORS } from "@/lib/stage-colors";

const CSS = readFileSync("src/styles/tokens.css", "utf8");
/** WCAG 2.2: 1.4.3 for text, 1.4.11 for the edges of controls and for graphics. */
const TEXT_RATIO = 4.5;
const EDGE_RATIO = 3;

type Palette = ReadonlyMap<string, string>;

/** The colours one block of tokens.css sets, from its opening line to its closing brace. */
function colorsIn(opening: string): Palette {
  const start = CSS.indexOf(opening);
  if (start < 0) throw new Error(`No "${opening}" in tokens.css`);
  const indent = /[ ]*$/.exec(CSS.slice(0, start))![0];
  const block = CSS.slice(start, CSS.indexOf(`\n${indent}}`, start));
  return new Map(
    [...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, hex]) => [
      name!,
      hex!,
    ]),
  );
}

const DAY = colorsIn("@theme {");
const NIGHT = colorsIn(".af-night {");
// What the stage does not set again it inherits from the page.
const SURFACES = { page: DAY, stage: new Map([...DAY, ...NIGHT]) } as const;

const BACKGROUNDS = ["canvas", "surface", "well", "raised"];
const WITH_SOFT_FILL = ["success", "warning", "error", "info", "modeled"];
const named = (pattern: RegExp) => [...DAY.keys()].filter((name) => pattern.test(name));
const SEVERITIES = named(/^severity-\d$/);
const EQUITY = named(/^equity-\d$/);
const TEXT = ["ink", "muted", "primary", ...WITH_SOFT_FILL, ...named(/^(source|place)-/)];
/** Art only, or the same light on both surfaces. */
const SHARED = /^(lamp|lamp-hot|on-lamp|dusk.*|leaf.*|soil|equity-\d)$/;

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((share) => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

function ratio(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

function contrast(palette: Palette, one: string, other: string): number {
  const [first, second] = [one, other].map((name) => {
    const hex = palette.get(name);
    if (!hex) throw new Error(`No colour token named ${name}`);
    return hex;
  });
  return ratio(first!, second!);
}

const pairs = (parts: readonly string[], fills: readonly string[]) =>
  parts.flatMap((part) => fills.map((fill) => [part, fill] as const));

describe.each(Object.entries(SURFACES))("colour tokens on the %s", (surface, palette) => {
  test.each([
    ...pairs(TEXT, BACKGROUNDS),
    ...WITH_SOFT_FILL.flatMap((tone) => pairs([tone, "ink"], [`${tone}-soft`])),
    ...pairs(["on-primary"], ["primary", "primary-hover"]),
    ...pairs(["on-lamp"], ["lamp", "lamp-hot"]),
    ...pairs(["on-severity"], SEVERITIES),
    ...pairs(["primary", "ink", "muted"], ["lamp-soft"]),
  ])("%s reads on %s", (text, fill) => {
    expect(contrast(palette, text, fill)).toBeGreaterThanOrEqual(TEXT_RATIO);
  });

  test.each(
    pairs(
      ["control", "focus", "route", ...SEVERITIES, ...(surface === "stage" ? EQUITY : [])],
      BACKGROUNDS,
    ),
  )("%s stands out on %s", (part, background) => {
    expect(contrast(palette, part, background)).toBeGreaterThanOrEqual(EDGE_RATIO);
  });
});

test("no colour is called inset, because Tailwind's ring-inset would then recolour the ring", () => {
  expect(DAY.has("inset")).toBe(false);
});

test("the stage sets every role again that the page sets", () => {
  expect([...DAY.keys()].filter((name) => !SHARED.test(name) && !NIGHT.has(name))).toEqual([]);
});

test("map paint and 3D scenes use the stage's own colours", () => {
  const tokens = Object.keys(STAGE_COLORS).map((name) => [name, SURFACES.stage.get(name)]);
  expect(STAGE_COLORS).toEqual(Object.fromEntries(tokens));
});

describe("lines on the night map", () => {
  const group = "transportation";
  const road = (id: string) =>
    String(nightPaint({ id, type: "line", "source-layer": group })["line-color"]);
  const ground = nightPaint({ id: "background", type: "background" })["background-color"];
  const FILLS = [
    ["land", String(ground)],
    ["a main road", road("highway_primary_inner")],
  ] as const;
  const LINES = [
    ["route before", STAGE_COLORS.ink],
    ["route after", STAGE_COLORS.route],
    ["stairs", STEPS_COLOR],
    ["paths in reach", REACH_COLOR],
    ["edge of the reach", REACH_EDGE_COLOR],
  ] as const;

  test.each(LINES.flatMap(([line, hex]) => FILLS.map(([fill, on]) => [line, fill, hex, on])))(
    "%s stands out on %s",
    (_line, _fill, hex, on) => {
      expect(ratio(hex!, on!)).toBeGreaterThanOrEqual(EDGE_RATIO);
    },
  );

  test("routes stand out on their own dark edge, whatever they cross", () => {
    expect(ratio(STAGE_COLORS.route, STAGE_COLORS.well)).toBeGreaterThanOrEqual(EDGE_RATIO);
    expect(ratio(STAGE_COLORS.ink, STAGE_COLORS.well)).toBeGreaterThanOrEqual(EDGE_RATIO);
  });

  test("footpaths stand out on land", () => {
    expect(ratio(WALKWAY_COLOR, String(ground))).toBeGreaterThanOrEqual(EDGE_RATIO);
  });
});
