import { describe, expect, test } from "vitest";
import { placeLabels } from "./map-labels";

const SIZE = { type: 10, dot: 4, width: 200 };

describe("placeLabels", () => {
  test("puts a name to the right of its point when there is room", () => {
    const [label] = placeLabels([{ id: "a", label: "Alma", at: [50, 50] }], SIZE);

    expect(label).toMatchObject({ anchor: "start", x: 57.5 });
  });

  test("turns a name to the left at the right edge of the map", () => {
    const [label] = placeLabels([{ id: "a", label: "Alma", at: [190, 50] }], SIZE);

    expect(label).toMatchObject({ anchor: "end" });
  });

  test("keeps a name off a neighbour's point", () => {
    const labels = placeLabels(
      [
        { id: "a", label: "Alma", at: [100, 50] },
        { id: "b", label: "Bern", at: [115, 50] },
      ],
      SIZE,
    );

    expect(labels.map(({ anchor }) => anchor)).toEqual(["end", "start"]);
  });

  test("leaves out a name that fits nowhere", () => {
    const crowd = ["a", "b", "c", "d", "e", "f"].map((id) => ({
      id,
      label: "Longtown",
      at: [100, 50] as const,
    }));

    expect(placeLabels(crowd, SIZE).length).toBeLessThan(crowd.length);
  });
});
