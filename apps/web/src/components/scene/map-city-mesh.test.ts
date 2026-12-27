import { describe, expect, it } from "vitest";
import { KIND, areaOf, type Point } from "./map-city-faces";
import { blockMesh, cutToTile, type BlockMesh, type TileBuilding } from "./map-city-mesh";

const SIZE = 1000;
const box = (x: number, z: number, wide: number, deep = wide): readonly Point[] => [
  [x, z],
  [x + wide, z],
  [x + wide, z + deep],
  [x, z + deep],
];
const building = (rings: TileBuilding["rings"], height = 30, base = 0): TileBuilding => ({
  rings,
  height,
  base,
});
type Triangle = { readonly kind: number; readonly corners: readonly (readonly number[])[] };
function trianglesOf({ place, wall, index }: BlockMesh): readonly Triangle[] {
  return Array.from({ length: index.length / 3 }, (_, triangle) => {
    const corners = [...index.slice(triangle * 3, triangle * 3 + 3)];
    return {
      kind: wall[corners[0]! * 4 + 3]!,
      corners: corners.map((corner) => [...place.slice(corner * 4, corner * 4 + 3)]),
    };
  });
}
/** Square metres seen from straight above. */
const flatArea = ({ corners: [a, b, c] }: Triangle) =>
  Math.abs((b![0]! - a![0]!) * (c![2]! - a![2]!) - (c![0]! - a![0]!) * (b![2]! - a![2]!)) / 200;

describe("blockMesh", () => {
  it("covers a flat roof but leaves its courtyard open", () => {
    // Arrange
    const courtyard = box(140, 140, 20).toReversed();

    // Act
    const mesh = blockMesh([building([box(100, 100, 60), courtyard])], SIZE, [0, 0]);

    // Assert: nothing lies over the middle of the courtyard.
    const roofs = trianglesOf(mesh).filter(({ kind }) => kind === KIND.flatRoof);
    const area = roofs.reduce((sum, triangle) => sum + flatArea(triangle), 0);
    expect(roofs.length).toBeGreaterThan(0);
    expect(area).toBeLessThan(60 * 60 - 20 * 20 + 150);
  });

  it("draws no wall where the tile's edge cuts a building in two", () => {
    const mesh = blockMesh([building([box(-20, 100, 60)])], SIZE, [0, 0]);

    const onEdge = trianglesOf(mesh).filter(
      ({ kind, corners }) => kind === KIND.wall && corners.every(([x]) => x === 0),
    );
    expect(mesh.buildings).toHaveLength(1);
    expect(onEdge).toEqual([]);
  });

  it("gives both halves of a cut building the same number, so they look alike", () => {
    // Arrange: the same building as two neighbouring tiles hold it.
    const left = blockMesh([building([box(970, 100, 60)])], SIZE, [5000, 0]);
    const right = blockMesh([building([box(-30, 100, 60)])], SIZE, [6000, 0]);

    // Act
    const numberOf = ({ facing }: BlockMesh) => facing[3];

    // Assert
    expect(numberOf(left)).toBe(numberOf(right));
  });

  it("numbers only the buildings that are left in the tile", () => {
    const outside = building([box(2000, 2000, 30)]);
    const inside = building([box(300, 300, 30)], 40);

    const mesh = blockMesh([outside, inside], SIZE, [0, 0]);

    expect(mesh.buildings.map(({ height }) => height)).toEqual([40]);
    expect(new Set(mesh.place.filter((_, index) => index % 4 === 3))).toEqual(new Set([0]));
  });

  it("puts a pitched roof on a small house and a flat one on a tower", () => {
    const kindsOf = (size: number, height: number) =>
      new Set(
        trianglesOf(blockMesh([building([box(100, 100, size)], height)], SIZE, [0, 0])).map(
          ({ kind }) => kind,
        ),
      );

    expect(kindsOf(10, 6)).toContain(KIND.pitchedRoof);
    expect(kindsOf(40, 90)).toContain(KIND.flatRoof);
    expect(kindsOf(40, 90)).not.toContain(KIND.pitchedRoof);
  });

  it("slopes the roof of a house with a wing toward all of its walls", () => {
    // Arrange: an L, too far from a rectangle for one ridge.
    const wing: readonly Point[] = [
      [100, 100],
      [116, 100],
      [116, 108],
      [108, 108],
      [108, 116],
      [100, 116],
    ];

    // Act
    const roof = trianglesOf(blockMesh([building([wing], 6)], SIZE, [0, 0])).filter(
      ({ kind }) => kind === KIND.pitchedRoof,
    );

    // Assert: together the slopes and the flat top cover the house, and no more.
    const covered = roof.reduce((sum, triangle) => sum + flatArea(triangle), 0);
    const top = Math.max(...roof.flatMap(({ corners }) => corners.map(([, y]) => y!)));
    expect(covered).toBeGreaterThan(areaOf(wing) * 0.95);
    expect(covered).toBeLessThan(areaOf(wing) * 1.05);
    expect(top).toBeGreaterThan(60);
  });

  it("starts a raised part at its own base", () => {
    const mesh = blockMesh([building([box(100, 100, 40)], 60, 45)], SIZE, [0, 0]);

    const heights = mesh.place.filter((_, index) => index % 4 === 1);
    expect(Math.min(...heights)).toBe(450);
  });
});

describe("cutToTile", () => {
  it.each([
    { where: "west", ring: box(-10, 10, 20), area: 200 },
    { where: "east", ring: box(990, 10, 20), area: 200 },
    { where: "north", ring: box(10, -10, 20), area: 200 },
    { where: "south", ring: box(10, 990, 20), area: 200 },
    { where: "no", ring: box(10, 10, 20), area: 400 },
  ])("keeps what lies inside the $where edge", ({ ring, area }) => {
    expect(areaOf(cutToTile(ring, SIZE))).toBeCloseTo(area);
  });
});
