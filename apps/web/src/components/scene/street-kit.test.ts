import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { describe, expect, it } from "vitest";
import { box, painted } from "./street-kit";

const numbers = (geometry: ReturnType<typeof painted>, name: string) => [
  ...geometry.getAttribute(name).array,
];

describe("the model kit", () => {
  it("rounds a box just like three.js does, standing on the middle of its foot", () => {
    const [w, h, d, bevel] = [10, 20, 5, 1.2];
    const expected = new RoundedBoxGeometry(w, h, d, 2, bevel).translate(3, 4 + h / 2, 5);

    const { geometry } = box([w, h, d], [3, 4, 5], "#ffffff", { bevel });

    for (const name of ["position", "normal"]) {
      const wanted = [...expected.getAttribute(name).array];
      const worst = Math.max(
        ...numbers(geometry, name).map((value, index) => Math.abs(value - wanted[index]!)),
      );
      expect(numbers(geometry, name)).toHaveLength(wanted.length);
      expect(worst).toBeLessThan(1e-4);
    }
  });

  it("gives every corner the part's colour", () => {
    const part = painted(box([1, 1, 1], [0, 0, 0], "#ff0000"));

    expect(new Set(numbers(part, "color"))).toEqual(new Set([1, 0]));
    expect(part.getAttribute("color").count).toBe(part.getAttribute("position").count);
  });
});
