import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { HOUSE, houseView, LOBBY_HEIGHT, onWayHome, WAY_HOME } from "./house-plan";

describe("the street of the apartment house", () => {
  it("brings the neighbour from the end of the street to the door", () => {
    const [start, door] = [WAY_HOME[0]!, WAY_HOME.at(-1)!];

    expect(onWayHome(0)).toMatchObject({ x: start[0], z: start[1], rolled: 0 });
    expect(onWayHome(2).x).toBeCloseTo(door[0]);
    expect(onWayHome(2).z).toBeCloseTo(door[1]);
    expect(onWayHome(1).rolled).toBeGreaterThan(onWayHome(0.5).rolled);
  });

  it.each([1.43, 1.52, 2.4])(
    "keeps every window and the door in a picture of %s to 1",
    (aspect) => {
      const { fieldOfView, from, at } = houseView(0.6, 0.12, aspect);
      const camera = new PerspectiveCamera(fieldOfView, aspect, 1, 2000);
      camera.position.set(...from);
      camera.lookAt(...at);
      camera.updateMatrixWorld();
      const { x, y, width, height } = HOUSE;
      const corners = [
        [x, LOBBY_HEIGHT + height, 0],
        [x + width, LOBBY_HEIGHT + height, 0],
        [x + width, LOBBY_HEIGHT + height, y],
        [x, 0, 0],
        [0, 0, 20],
      ].map((corner) => new Vector3(...corner).project(camera));

      corners.forEach((corner) => {
        expect(Math.abs(corner.x)).toBeLessThan(0.97);
        expect(Math.abs(corner.y)).toBeLessThan(0.9);
      });
    },
  );
});
