import { Group } from "three";
import { project } from "@/components/home/iso";
import {
  HALF,
  type BoardBarrier,
  type Point,
  type RouteBoard,
} from "@/components/routing/route-board";
import { buildTree } from "./street-greenery";
import { buildHomes, type Block } from "./street-homes";
import { assemble, ball, box, post, type Finishes, type Part } from "./street-kit";
import { barricade, stripedBoard } from "./street-repairs";

// The street board of a checked trip: its streets cut out of the ground, homes and trees where
// there is room, and a barricade or its repair at each barrier.

const [GRASS, ASPHALT, PAVING] = ["#2f6e53", "#2a3a43", "#8ba0a2"];
const [GRAVEL, SOIL] = ["#8d8478", "#5a4030"];
const ROAD = { width: 30, top: 0.5 } as const;
const WALK = { width: 15, top: 1.3 } as const;
/** How high the traveler and the repairs stand. */
export const GROUND = WALK.top;

function strip([from, to]: readonly [Point, Point], width: number, top: number, color: string) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const middle = [(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2] as const;
  return [
    box([length, top, width], middle, color, { turn: [0, -Math.atan2(dy, dx), 0] }),
    // Round corners where two stretches meet.
    ...[from, to].map(([x, y]) =>
      post([width / 2, width / 2, top], [x, 0, y], color, { sides: 24 }),
    ),
  ];
}

const layer = (low: number, high: number, color: string, inset = 0): Part =>
  box([(HALF - inset) * 2, high, (HALF - inset) * 2], [0, low, 0], color);

/** Whether something this wide and tall, standing at x and y, would cover a point behind it. */
function covers([x, y]: Point, wide: number, tall: number, point: Point): boolean {
  if (Math.hypot(point[0] - x, point[1] - y) < wide) return true;
  const [ax, ay] = project(x, y);
  const [bx, by] = project(...point);
  return Math.abs(ax - bx) < wide && by < ay + wide * 0.5 && by > ay - tall - wide * 0.5;
}

const SAMPLES = 8;
const HOME = { width: 36, depth: 32, height: 34 } as const;

/** Places on a loose grid from which nothing hides the streets. */
function freePlaces(streets: RouteBoard["streets"], wide: number, tall: number, step: number) {
  const points = streets.flatMap(([from, to]) =>
    Array.from({ length: SAMPLES + 1 }, (_, index): Point => {
      const share = index / SAMPLES;
      return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    }),
  );
  const reach = HALF - wide * 0.62;
  const count = Math.floor((reach * 2) / step) + 1;
  const along = Array.from({ length: count }, (_, index) => -reach + index * step);
  return along
    .flatMap((x) => along.map((y): Point => [x, y]))
    .filter((place) => !points.some((point) => covers(place, wide, tall, point)));
}

export function buildRouteStreet(finishes: Finishes, { streets }: RouteBoard): readonly Group[] {
  const homePlaces = freePlaces(streets, 34, HOME.height, 47);
  const blocks = homePlaces.map(([x, y], index): Block => ({
    x: x - HOME.width / 2,
    y: y - HOME.depth / 2,
    ...HOME,
    style: (index * 2 + 2) % 6,
  }));
  const homes = buildHomes(finishes, blocks);
  homes.light((home, pane) => ((home * 7 + pane * 5) % 11 < 4 ? 0.85 : 0), []);
  const trees = freePlaces(streets, 15, 22, 23)
    .filter((place) => homePlaces.every((home) => !covers(home, 30, 0, place)))
    .filter((_, index) => index % 2 === 0)
    .map(([x, y], index) => {
      const { group } = buildTree(finishes, index, 0.42 + (index % 3) * 0.06);
      group.position.set(x, 0, y);
      return group;
    });
  const ground = assemble(
    [
      layer(-22, 13, SOIL),
      layer(-9, 5, GRAVEL),
      layer(-4, 4, GRASS),
      ...streets.flatMap((street) => strip(street, ROAD.width, ROAD.top, ASPHALT)),
      ...streets.flatMap((street) => strip(street, WALK.width, WALK.top, PAVING)),
    ],
    finishes,
  );
  return [ground, ...homes.groups, ...trees];
}

export type BarrierModel = {
  readonly group: Group;
  /** 0 is blocked, 1 is repaired; in between, one sinks away and the other comes up. */
  readonly mend: (share: number) => void;
};

/** Raised yellow domes on a new slab, as where a curb ramp has been built. */
const REPAIR: readonly Part[] = [
  box([15, 0.9, 15], [0, 0, 0], "#d6dedb", { finish: "stone", bevel: 0.3 }),
  box([9, 0.5, 11], [0, 0.8, 0], "#ffb93b", { bevel: 0.2 }),
  ...[-3, 0, 3].flatMap((x) => [-4, -1.3, 1.3, 4].map((z) => ball(0.8, [x, 1.3, z], "#ffd27d"))),
];

export function buildBarriers(
  finishes: Finishes,
  barriers: readonly BoardBarrier[],
): readonly BarrierModel[] {
  const stripes = stripedBoard();
  return barriers.map(({ at, angle }) => {
    const { group: blocker, lamps } = barricade(finishes, stripes);
    lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
    // Across the street, not along it.
    blocker.rotation.y = Math.PI / 2;
    const repair = assemble(REPAIR, finishes);
    const group = new Group();
    group.add(blocker, repair);
    group.position.set(at[0], GROUND, at[1]);
    group.rotation.y = -angle;
    return {
      group,
      mend(share) {
        const [gone, laid] = [Math.min(1, share * 2), Math.max(0, share * 2 - 1)];
        blocker.visible = gone < 1;
        blocker.scale.setScalar(0.72 * Math.max(0.001, 1 - gone));
        repair.visible = laid > 0;
        repair.position.y = (laid - 1) * 1.6;
      },
    };
  });
}
