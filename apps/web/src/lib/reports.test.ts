import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CITIES } from "./cities";

describe("downloadable reports", () => {
  it.each(CITIES.map(({ slug }) => slug))("ships a PDF for %s", (slug) => {
    expect(readFileSync(`public/reports/${slug}.pdf`).subarray(0, 4).toString()).toBe("%PDF");
  });

  it.each(CITIES.map(({ slug }) => slug))("ships a readable web page for %s", (slug) => {
    expect(readFileSync(`public/reports/${slug}.html`, "utf8")).toContain('<html lang="en">');
  });
});
