import type { Block } from "./street-homes";

// Where things stand on the street of the pilot page's apartment house. Its front wall is at z = 0
// and the street runs along x in front of it.

export const LOBBY_HEIGHT = 26;
/** The storeys with the windows, which stand on the lobby. */
export const HOUSE: Block = {
  x: -94,
  y: -98,
  width: 188,
  depth: 98,
  height: 82,
  style: 2,
  roof: 0,
  isOnlyHomes: true,
};
export const NEIGHBOURS: readonly Block[] = [
  { x: -236, y: -112, width: 112, depth: 96, height: 100, style: 5 },
  { x: -372, y: -120, width: 110, depth: 100, height: 82, style: 3 },
  { x: -300, y: -330, width: 120, depth: 90, height: 154, style: 0 },
  { x: -150, y: -300, width: 130, depth: 90, height: 172, style: 3 },
  { x: 24, y: -330, width: 120, depth: 90, height: 136, style: 5 },
  { x: 196, y: -390, width: 120, depth: 90, height: 118, style: 1 },
];
export const SIDEWALK = { from: 0, to: 42 } as const;
export const ROAD = { from: 42, to: 150 } as const;

type Stop = readonly [x: number, z: number];
/** Along the sidewalk, and round to the door. */
export const WAY_HOME: readonly Stop[] = [
  [-150, 27],
  [-26, 27],
  [-6, 24],
  [0, 17],
];

const lengthOf = ([ax, az]: Stop, [bx, bz]: Stop) => Math.hypot(bx - ax, bz - az);

/** Where someone on the way home is once `share` of it is behind them, and which way they face. */
export function onWayHome(share: number) {
  const legs = WAY_HOME.slice(1).map((to, index) => {
    const from = WAY_HOME[index]!;
    return { from, to, length: lengthOf(from, to) };
  });
  const whole = legs.reduce((sum, { length }) => sum + length, 0);
  let left = Math.min(1, Math.max(0, share)) * whole;
  const leg = legs.find(({ length }, index) => {
    if (left <= length || index === legs.length - 1) return true;
    left -= length;
    return false;
  })!;
  const part = Math.min(1, left / leg.length);
  const [dx, dz] = [leg.to[0] - leg.from[0], leg.to[1] - leg.from[1]];
  return {
    x: leg.from[0] + dx * part,
    z: leg.from[1] + dz * part,
    heading: Math.atan2(dx, dz),
    rolled: Math.min(1, Math.max(0, share)) * whole,
  };
}

export type HouseView = {
  readonly fieldOfView: number;
  readonly from: readonly [x: number, y: number, z: number];
  readonly at: readonly [x: number, y: number, z: number];
};
/** The house and its water tower with some air round them: `tall` and `wide` always fit. */
const LENS = { away: 460, tall: 222, wide: 262 } as const;
const LOOKS_AT = [6, 55, -34] as const;

/** Seen from across the street. `yaw` goes round to the right and `pitch` up, both in radians. */
export function houseView(yaw: number, pitch: number, aspect: number): HouseView {
  const tall = Math.max(LENS.tall, LENS.wide / aspect);
  const [x, y, z] = LOOKS_AT;
  return {
    fieldOfView: (Math.atan(tall / 2 / LENS.away) * 360) / Math.PI,
    from: [
      x + Math.sin(yaw) * Math.cos(pitch) * LENS.away,
      y + Math.sin(pitch) * LENS.away,
      z + Math.cos(yaw) * Math.cos(pitch) * LENS.away,
    ],
    at: [x, y, z],
  };
}
