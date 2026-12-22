import { describe, expect, test } from "vitest";
import { CITIES } from "./cities";
import { US_MAP, usPoint } from "./us-projection";

describe("usPoint", () => {
  test("puts the middle of the map at its center", () => {
    const [x, y] = usPoint({ lng: -96, lat: 38 });

    expect(x).toBeCloseTo(US_MAP.width / 2);
    expect(y).toBeCloseTo(US_MAP.height / 2);
  });

  test("puts north up and east to the right", () => {
    const [seattleX, seattleY] = usPoint({ lng: -122.33, lat: 47.6 });
    const [miamiX, miamiY] = usPoint({ lng: -80.19, lat: 25.76 });

    expect(seattleX).toBeLessThan(miamiX);
    expect(seattleY).toBeLessThan(miamiY);
  });

  test.each(CITIES.map((city) => [city.name, city] as const))(
    "keeps %s inside the map",
    (_name, { center }) => {
      const [x, y] = usPoint(center);

      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(US_MAP.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(US_MAP.height);
    },
  );
});
