// Draws each demo city's streets at night as a small picture for the home page cards:
//   node scripts/build-city-plans.mjs
// Also draws the city's barriers as dots to lay over it, <slug>-dots.svg.
// Reads the models scripts/build-city-models.mjs wrote (OpenStreetMap, ODbL) and writes
// public/city-models/<slug>.svg, in metres from the model's middle. Rerun after the models change.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const DECIMETRES = 10;
const METRES_PER_DEGREE = 111_320;
/** How wide a barrier's dot is, in metres on the ground. */
const DOT_M = 18;
const BARRIERS = new URL("../src/lib/city-barriers/", import.meta.url);
const FOLDER = new URL("../public/city-models/", import.meta.url);
/** By street class, narrowest first: the glow and the line, as [colour, width in metres, opacity]. */
const STROKES = {
  1: [["#235567", 5, 1]],
  2: [
    ["#ffab4a", 24, 0.08],
    ["#3b7387", 8, 1],
  ],
  3: [
    ["#ffab4a", 46, 0.16],
    ["#ffab4a", 22, 0.2],
    ["#c99a55", 9, 1],
  ],
};

const outline = ([, ...numbers]) => {
  const points = Array.from({ length: numbers.length / 2 }, (_, index) => [
    Math.round(numbers[index * 2] / DECIMETRES),
    -Math.round(numbers[index * 2 + 1] / DECIMETRES),
  ]);
  return `M${points.map((point) => point.join(" ")).join("L")}`;
};

/** Every barrier inside the picture. A line of no length with round ends is a dot. */
function dots(slug, center, radius) {
  const barriers = JSON.parse(readFileSync(new URL(`${slug}.json`, BARRIERS)));
  const perLng = METRES_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180);
  const path = barriers
    .map(({ lng, lat }) => [
      Math.round((lng - center.lng) * perLng),
      Math.round((center.lat - lat) * METRES_PER_DEGREE),
    ])
    .filter(([x, y]) => Math.hypot(x, y) < radius)
    .map(([x, y]) => `M${x} ${y}h0`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-radius} ${-radius} ${radius * 2} ${radius * 2}"><path d="${path}" stroke="#ff8b78" stroke-width="${DOT_M}" stroke-linecap="round"/></svg>\n`;
}

for (const file of readdirSync(FOLDER).filter((name) => name.endsWith(".json"))) {
  const { slug, center, radius, streets } = JSON.parse(readFileSync(new URL(file, FOLDER)));
  const groups = Object.entries(STROKES).map(([kind, strokes]) => {
    const path = streets
      .filter(([width]) => width === Number(kind))
      .map(outline)
      .join("");
    const id = `s${kind}`;
    const lines = strokes.map(
      ([color, width, opacity]) =>
        `<use href="#${id}" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`,
    );
    return { definition: `<path id="${id}" d="${path}"/>`, lines: lines.join("") };
  });
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-radius} ${-radius} ${radius * 2} ${radius * 2}">`,
    `<defs>${groups.map(({ definition }) => definition).join("")}</defs>`,
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">`,
    groups.map(({ lines }) => lines).join(""),
    "</g></svg>\n",
  ].join("");
  writeFileSync(new URL(file.replace(".json", ".svg"), FOLDER), svg);
  writeFileSync(new URL(file.replace(".json", "-dots.svg"), FOLDER), dots(slug, center, radius));
  console.log(file, `${(svg.length / 1024).toFixed(1)} KB`);
}
