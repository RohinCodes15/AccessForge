// Draws each demo city's streets at night as a small picture for the home page cards:
//   node scripts/build-city-plans.mjs
// Reads the models scripts/build-city-models.mjs wrote (OpenStreetMap, ODbL) and writes
// public/city-models/<slug>.svg, in metres from the model's middle. Rerun after the models change.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const DECIMETRES = 10;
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

for (const file of readdirSync(FOLDER).filter((name) => name.endsWith(".json"))) {
  const { radius, streets } = JSON.parse(readFileSync(new URL(file, FOLDER)));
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
  console.log(file, `${(svg.length / 1024).toFixed(1)} KB`);
}
