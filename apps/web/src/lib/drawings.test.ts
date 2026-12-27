import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BARRIER_DRAWINGS,
  PLACE_DRAWINGS,
  SOURCE_DRAWINGS,
  STATUS_DRAWINGS,
  drawingElement,
} from "./drawings";

const PICTURES = Object.values({ ...BARRIER_DRAWINGS, ...PLACE_DRAWINGS, ...SOURCE_DRAWINGS });

describe("symbols", () => {
  it("has a picture of its own for every barrier, place and source", () => {
    PICTURES.forEach(({ picture }) => expect(existsSync(`public${picture}`), picture).toBe(true));
    expect(new Set(PICTURES.map(({ picture }) => picture)).size).toBe(PICTURES.length);
  });

  it("draws every status differently", () => {
    const sketches = Object.values(STATUS_DRAWINGS).map(({ lines }) => lines.join());
    expect(new Set(sketches).size).toBe(sketches.length);
  });

  it("makes a decorative picture that cannot be dragged off the map", () => {
    const image = drawingElement(BARRIER_DRAWINGS.obstruction, "size-6");
    expect(image).toHaveAttribute("alt", "");
    expect(image).toHaveProperty("draggable", false);
  });

  it("makes a hidden sketch for the rest", () => {
    const sketch = drawingElement(STATUS_DRAWINGS.resolved, "size-6");
    expect(sketch.tagName).toBe("svg");
    expect(sketch).toHaveAttribute("aria-hidden", "true");
  });
});
