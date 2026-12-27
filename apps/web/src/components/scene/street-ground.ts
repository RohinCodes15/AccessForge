import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
} from "three";
import { BLOCKED_AT, STREET } from "@/components/home/block-story";
import {
  CURB,
  poseAt,
  RAMPS,
  rampShare,
  type Pose,
  type Ramp,
  type StoryRamp,
} from "@/components/home/story-path";
import { REACH } from "@/components/home/street-traffic";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { assemble, box, type Finishes, type Part } from "./street-kit";

// The ground itself: asphalt, paint, sidewalks, the corners whose curbs sink into ramps, and the
// line of the trip.

const PAVING = "#6f8589";
const CURBSTONE = "#a3b3b3";
const PAINT = "#dfe8e4";
/** The square at each corner that ramps are cut into. */
const CORNER = 44;
const { alongX, alongY } = STREET;

/** Each block as its outline, leaving out the corner square where one stands. */
const BLOCKS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [REACH.from, REACH.from],
    [alongY.from, REACH.from],
    [alongY.from, alongX.from - CORNER],
    [alongY.from - CORNER, alongX.from - CORNER],
    [alongY.from - CORNER, alongX.from],
    [REACH.from, alongX.from],
  ],
  [
    [alongY.to, REACH.from],
    [REACH.to, REACH.from],
    [REACH.to, alongX.from],
    [alongY.to + CORNER, alongX.from],
    [alongY.to + CORNER, alongX.from - CORNER],
    [alongY.to, alongX.from - CORNER],
  ],
  [
    [REACH.from, alongX.to],
    [alongY.from - CORNER, alongX.to],
    [alongY.from - CORNER, alongX.to + CORNER],
    [alongY.from, alongX.to + CORNER],
    [alongY.from, REACH.to],
    [REACH.from, REACH.to],
  ],
  [
    [alongY.to, alongX.to],
    [REACH.to, alongX.to],
    [REACH.to, REACH.to],
    [alongY.to, REACH.to],
  ],
];

function block(outline: (typeof BLOCKS)[number]): Part {
  const shape = new Shape();
  outline.forEach(([x, z], index) => (index ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const geometry = new ExtrudeGeometry(shape, { depth: CURB, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, -CURB, 0);
  return { geometry, color: PAVING, finish: "paving" };
}

function paint(): readonly Part[] {
  const flat = (w: number, d: number, x: number, z: number) =>
    box([w, 0.25, d], [x, -CURB, z], PAINT);
  const range = (from: number, to: number, step: number) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);
  const [midZ, midX] = [(alongX.from + alongX.to) / 2, (alongY.from + alongY.to) / 2];
  return [
    ...range(alongX.from + 8, alongX.to - 6, 12.4).map((z) => flat(34, 6.4, 180, z)),
    ...range(alongY.from + 8, alongY.to - 6, 12.6).map((x) => flat(6.4, 34, x, 150)),
    ...[...range(REACH.from, 130, 26), ...range(alongY.to + 24, REACH.to, 26)].map((x) =>
      flat(12, 1.6, x, midZ),
    ),
    ...[...range(REACH.from, 104, 26), ...range(alongX.to + 24, REACH.to, 26)].map((z) =>
      flat(1.6, 12, midX, z),
    ),
    flat(3, 40, 157, 239),
    flat(3, 40, alongY.to + 5, 195),
    flat(40, 3, 223, 127),
    flat(40, 3, 269, alongX.to + 5),
  ];
}

export function buildGround(finishes: Finishes): Group {
  const span = REACH.to - REACH.from;
  const middle = (REACH.to + REACH.from) / 2;
  const asphalt = box([span, 1, span], [middle, -CURB - 1, middle], "#223038");
  // A light curbstone along each block, stopping at the corners with ramps.
  const stones: readonly Part[] = [
    box(
      [alongY.from - CORNER - REACH.from, CURB + 0.2, 3],
      [(alongY.from - CORNER + REACH.from) / 2, -CURB, alongX.from - 1.4],
      CURBSTONE,
    ),
    box(
      [alongY.from - CORNER - REACH.from, CURB + 0.2, 3],
      [(alongY.from - CORNER + REACH.from) / 2, -CURB, alongX.to + 1.4],
      CURBSTONE,
    ),
    box(
      [REACH.to - alongY.to - CORNER, CURB + 0.2, 3],
      [(REACH.to + alongY.to + CORNER) / 2, -CURB, alongX.from - 1.4],
      CURBSTONE,
    ),
    box(
      [REACH.to - alongY.to, CURB + 0.2, 3],
      [(REACH.to + alongY.to) / 2, -CURB, alongX.to + 1.4],
      CURBSTONE,
    ),
    box(
      [3, CURB + 0.2, alongX.from - CORNER - REACH.from],
      [alongY.from - 1.4, -CURB, (alongX.from - CORNER + REACH.from) / 2],
      CURBSTONE,
    ),
    box(
      [3, CURB + 0.2, alongX.from - CORNER - REACH.from],
      [alongY.to + 1.4, -CURB, (alongX.from - CORNER + REACH.from) / 2],
      CURBSTONE,
    ),
    box(
      [3, CURB + 0.2, REACH.to - alongX.to - CORNER],
      [alongY.from - 1.4, -CURB, (REACH.to + alongX.to + CORNER) / 2],
      CURBSTONE,
    ),
    box(
      [3, CURB + 0.2, REACH.to - alongX.to],
      [alongY.to + 1.4, -CURB, (REACH.to + alongX.to) / 2],
      CURBSTONE,
    ),
  ];
  const lawns: readonly Part[] = [
    box([200, 0.5, 200], [416, 0, 388], "#2f6e53", { bevel: 0.2 }),
    box([70, 0.5, 68], [120, 0, 402], "#35785a", { bevel: 0.2 }),
    // Yards behind the buildings.
    box([330, 0.5, 270], [10, 0, -140], "#24564a", { bevel: 0.2 }),
    box([320, 0.5, 290], [476, 0, -150], "#24564a", { bevel: 0.2 }),
    // Paths across the park, meeting at the fountain.
    box([14, 0.7, 200], [388, 0, 388], "#b7a98f"),
    box([200, 0.7, 14], [416, 0, 342], "#b7a98f"),
  ];
  return assemble([asphalt, ...paint(), ...BLOCKS.map(block), ...stones, ...lawns], finishes);
}

export type Corner = {
  readonly mesh: Mesh;
  /** 0 is a full curb, 1 the finished ramp: one share for all of its ramps, or one for each. */
  readonly lower: (...shares: readonly number[]) => void;
};

const isStoryStreet = (x: number, z: number) =>
  (x > alongY.from && x < alongY.to) || (z > alongX.from && z < alongX.to);
const STEPS = 44;
const SKIRT = -CURB - 0.5;

/** A corner square whose surface follows its ramps, so a curb can sink into one as you watch. */
export function buildCorner(
  {
    left,
    top,
    size = CORNER,
  }: { readonly left: number; readonly top: number; readonly size?: number },
  ramps: readonly Ramp[],
  paving: Finishes["paving"],
  isStreet: (x: number, z: number) => boolean = isStoryStreet,
): Corner {
  const lines = (from: number) => [
    from,
    ...Array.from({ length: STEPS + 1 }, (_, index) => from + (index * size) / STEPS),
    from + size,
  ];
  const [xs, zs] = [lines(left), lines(top)];
  const row = xs.length;
  const isSkirt = (index: number) => index === 0 || index === row - 1;
  const position = new Float32Array(row * row * 3);
  const uv = new Float32Array(row * row * 2);
  const color = new Float32Array(row * row * 3);
  const surface = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    flatShading: true,
    map: (paving as MeshStandardMaterial).map,
  });
  const index = Array.from({ length: (row - 1) * (row - 1) }, (_, cell) => {
    const a = Math.floor(cell / (row - 1)) * row + (cell % (row - 1));
    return [a, a + row, a + 1, a + 1, a + row, a + row + 1];
  }).flat();
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setIndex(index);
  const lower = (...shares: readonly number[]) => {
    zs.forEach((z, down) =>
      xs.forEach((x, across) => {
        const at = down * row + across;
        const depth = Math.max(
          ...ramps.map((ramp, index) => (shares[index] ?? shares[0]!) * rampShare(ramp, x, z)),
        );
        const y = isSkirt(across) || isSkirt(down) ? SKIRT : -CURB * depth;
        position.set([x, y, z], at * 3);
        uv.set([x / 24, z / 24], at * 2);
        // New concrete is paler than the old sidewalk; the curb keeps its light edge.
        const isEdge =
          isStreet(x - 2.6, z) ||
          isStreet(x + 2.6, z) ||
          isStreet(x, z - 2.6) ||
          isStreet(x, z + 2.6);
        const pale = depth > 0.01 || isEdge ? 1 : 0;
        color.set(pale ? [0.4, 0.47, 0.465] : [0.159, 0.235, 0.25], at * 3);
      }),
    );
    geometry.getAttribute("position").needsUpdate = true;
    geometry.getAttribute("color").needsUpdate = true;
    geometry.computeVertexNormals();
  };
  const mesh = new Mesh(geometry, surface);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, lower };
}

export function buildCorners(finishes: Finishes): {
  readonly near: Corner;
  readonly far: Corner;
  readonly existing: Corner;
} {
  const only = (...ids: readonly StoryRamp["id"][]) => RAMPS.filter(({ id }) => ids.includes(id));
  const existing = buildCorner(
    { left: alongY.from - CORNER, top: alongX.from - CORNER },
    only("existing-cross", "existing-side"),
    finishes.paving,
  );
  existing.lower(1);
  return {
    near: buildCorner(
      { left: alongY.from - CORNER, top: alongX.to },
      only("ramp-near"),
      finishes.paving,
    ),
    far: buildCorner(
      { left: alongY.to, top: alongX.from - CORNER },
      only("ramp-far"),
      finishes.paving,
    ),
    existing,
  };
}

export type Line = {
  readonly group: Group;
  /** How much of the whole trip is drawn, and how strongly. */
  readonly draw: (share: number, opacity: number) => void;
};
const LINE_POINTS = 260;

/** A trip as a strip of light laid over sidewalks, ramps and street, along `placeAt`. */
export function buildRibbon(
  color: string,
  placeAt: (share: number) => Omit<Pose, "pitch">,
  upTo = 1,
): Line {
  const group = new Group();
  const strips = [
    { width: 5, opacity: 1, lift: 0.75 },
    { width: 17, opacity: 0.2, lift: 0.65 },
  ].map(({ width, opacity, lift }) => {
    const points = Array.from({ length: LINE_POINTS + 1 }, (_, index) => {
      const { x, y, height, heading } = placeAt((index / LINE_POINTS) * upTo);
      const [sx, sz] = [(Math.cos(heading) * width) / 2, (-Math.sin(heading) * width) / 2];
      return [x - sx, height + lift, y - sz, x + sx, height + lift, y + sz];
    }).flat();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    geometry.setIndex(
      Array.from({ length: LINE_POINTS }, (_, index) => {
        const a = index * 2;
        return [a, a + 1, a + 2, a + 1, a + 3, a + 2];
      }).flat(),
    );
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      toneMapped: false,
      depthWrite: false,
      side: 2,
      ...(opacity < 1 ? { blending: AdditiveBlending } : {}),
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { geometry, material, opacity };
  });
  return {
    group,
    draw(share, strength) {
      group.visible = share > 0 && strength > 0;
      strips.forEach(({ geometry, material, opacity }) => {
        geometry.setDrawRange(0, Math.round((share / upTo) * LINE_POINTS) * 6);
        material.opacity = opacity * strength;
      });
    },
  };
}
export const buildLine = (color: string) => buildRibbon(color, poseAt);
export const buildBlockedLine = () => buildRibbon(STAGE_COLORS.error, poseAt, BLOCKED_AT);
