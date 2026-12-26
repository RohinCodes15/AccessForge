import {
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  SpotLight,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
} from "three";
import {
  assemble,
  ball,
  drawnTexture,
  post,
  type At,
  type Part,
} from "@/components/scene/street-kit";
import type { Set, Shoot } from "./studio";

// The footer's street lamp: a bell hanging from a shepherd's crook, after the mission bells that
// mark El Camino Real through Fremont. It is only ever a picture, so it can be as fine as it likes.

const IRON = "#47666f";
const IRON_EDGE = "#6d8f98";
const BRONZE = "#a8743c";
const LIGHT = "#ffbe62";

type Point = readonly [number, number];

const metal = (geometry: BufferGeometry, color: string): Part => ({
  geometry,
  color,
  finish: "metal",
});
/** A turned shape: its outline as [radius, height], from the bottom up, with the corners eased. */
const turned = (outline: readonly Point[], [x, y, z]: At, color: string): Part => {
  const curve = new CatmullRomCurve3(
    outline.map(([radius, height]) => new Vector3(radius, height)),
  );
  const eased = curve.getPoints(outline.length * 12).map((at) => new Vector2(at.x, at.y));
  return metal(new LatheGeometry(eased, 96).translate(x, y, z), color);
};
const ring = (radius: number, thickness: number, at: At, color: string): Part =>
  metal(new TorusGeometry(radius, thickness, 16, 64).rotateX(Math.PI / 2).translate(...at), color);
/** A forged rod bent through these points. */
const rod = (points: readonly Point[], thickness: number, color: string): Part =>
  metal(
    new TubeGeometry(
      new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0))),
      160,
      thickness,
      16,
    ),
    color,
  );

const FLUTES = 10;
/** The column, with grooves down its length. */
function fluted(top: number, foot: number, height: number, y: number): Part {
  const geometry = new CylinderGeometry(top, foot, height, FLUTES * 12, 1, true);
  const position = geometry.getAttribute("position") as BufferAttribute;
  for (let index = 0; index < position.count; index += 1) {
    const [x, z] = [position.getX(index), position.getZ(index)];
    const groove = 1 - 0.2 * Math.abs(Math.sin((Math.atan2(x, z) * FLUTES) / 2)) ** 3;
    position.setXYZ(index, x * groove, position.getY(index), z * groove);
  }
  geometry.computeVertexNormals();
  return metal(geometry.translate(0, y + height / 2, 0), IRON);
}

const CROOK_RADIUS = 6.5;
const CROOK_Y = 44;
/** Where the bell hangs, and how high its rim is. */
const BELL = { x: CROOK_RADIUS * 2, rim: 32.4 } as const;

/** Up from the column, over in a half circle, and curled back on itself at the tip. */
const crook = (): readonly Point[] => [
  [0, 37],
  [0, 41],
  ...Array.from({ length: 13 }, (_, step): Point => {
    const angle = Math.PI * (1 - step / 12);
    return [
      CROOK_RADIUS + Math.cos(angle) * CROOK_RADIUS,
      CROOK_Y + Math.sin(angle) * CROOK_RADIUS,
    ];
  }),
  [BELL.x, 42.6],
];
/** A scroll that braces the crook: it leaves the column and winds inward. */
const scroll = (): readonly Point[] => [
  [0.4, 36.4],
  ...Array.from({ length: 26 }, (_, step): Point => {
    const angle = -Math.PI * 0.75 + (step / 25) * Math.PI * 3.1;
    const radius = 3.5 * (1 - step / 25) + 0.75;
    return [4.3 + Math.cos(angle) * radius, 43.2 + Math.sin(angle) * radius];
  }),
];

const PLINTH: readonly Point[] = [
  [0, 0],
  [4.1, 0],
  [4.1, 1.1],
  [3.5, 1.5],
  [3.4, 2.4],
  [2.7, 3],
  [2.5, 4],
  [2.9, 5.4],
  [2.8, 6.8],
  [1.9, 8.6],
  [1.6, 9.4],
  [0, 9.4],
];
/** Out over the shoulder and down the inside again, so that the bell has a wall. */
const SHADE: readonly Point[] = [
  [5.5, 0],
  [5.6, 0.35],
  [4.7, 1.5],
  [4, 3.2],
  [3.6, 5.2],
  [3, 6.8],
  [1.7, 7.8],
  [0.6, 8.1],
  [0.6, 7.7],
  [1.6, 7.4],
  [2.7, 6.4],
  [3.3, 5],
  [3.7, 3.1],
  [4.4, 1.4],
  [5.3, 0.1],
];

function solids(): readonly Part[] {
  return [
    turned(PLINTH, [0, 0, 0], IRON),
    ring(3.45, 0.22, [0, 2.1, 0], IRON_EDGE),
    ring(1.75, 0.35, [0, 9.4, 0], IRON_EDGE),
    fluted(0.95, 1.45, 26, 9.4),
    ring(1.05, 0.42, [0, 22, 0], IRON_EDGE),
    turned(
      [
        [0.95, 0],
        [1.7, 0.7],
        [1.7, 1.3],
        [0.9, 2.2],
      ],
      [0, 35, 0],
      IRON_EDGE,
    ),
    rod(crook(), 0.72, IRON),
    rod(scroll(), 0.42, IRON_EDGE),
    ball(0.85, [4.35, 43.2, 0], BRONZE, { finish: "metal" }),
    ring(0.78, 0.26, [BELL.x, 42.4, 0], IRON_EDGE),
    post([0.55, 0.9, 1.9], [BELL.x, 40.4, 0], IRON_EDGE, { finish: "metal", sides: 32 }),
    turned(SHADE, [BELL.x, BELL.rim, 0], BRONZE),
    ring(5.45, 0.24, [BELL.x, BELL.rim + 0.2, 0], "#d39a55"),
    ring(3.72, 0.16, [BELL.x, BELL.rim + 4.8, 0], "#d39a55"),
  ];
}

/** The light in the air: soft at the sides, and gone before it reaches the picture's edges. */
const beam = () =>
  drawnTexture(512, 512, (pen) => {
    const picture = pen.createImageData(512, 512);
    for (let index = 0; index < 512 * 512; index += 1) {
      const [across, down] = [((index % 512) - 255.5) / 256, Math.floor(index / 512) / 511];
      const side = Math.min(1, Math.abs(across) / (0.3 + down * 0.68));
      const strength = (1 - side * side) ** 2 * (0.1 + 0.55 * (1 - down) ** 1.8);
      picture.data.set([255, 190, 92, strength * 255], index * 4);
    }
    pen.putImageData(picture, 0, 0);
  });
/** The lit globe: hottest up inside the bell, amber below. */
const embers = () =>
  drawnTexture(8, 256, (pen) => {
    const fall = pen.createLinearGradient(0, 0, 0, 256);
    fall.addColorStop(0.45, "#fff6df");
    fall.addColorStop(0.68, "#ffe0a0");
    fall.addColorStop(1, "#ffb041");
    pen.fillStyle = fall;
    pen.fillRect(0, 0, 8, 256);
  });

function light(spot: Set["spot"]): Group {
  const group = new Group();
  const air = (map: Set["spot"], opacity: number) =>
    new MeshBasicMaterial({
      map,
      color: map === spot ? LIGHT : "#ffffff",
      opacity,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    });
  const shaft = new Mesh(new PlaneGeometry(32, BELL.rim), air(beam(), 1));
  shaft.position.set(BELL.x, BELL.rim / 2, 0);
  shaft.rotation.y = -TURN;
  const halo = new Mesh(new PlaneGeometry(24, 24), air(spot, 0.4));
  halo.position.set(BELL.x, BELL.rim, 0);
  halo.rotation.y = -TURN;
  const pool = new Mesh(new PlaneGeometry(26, 26).rotateX(-Math.PI / 2), air(spot, 0.75));
  pool.position.set(BELL.x, 0.05, 0);
  const glow = new PointLight(LIGHT, 800, 90, 1.5);
  glow.position.set(BELL.x, BELL.rim + 0.6, 0);
  // The bell keeps the light off what is above it.
  glow.castShadow = true;
  glow.shadow.mapSize.set(512, 512);
  glow.shadow.radius = 10;
  glow.shadow.bias = -0.004;
  glow.shadow.camera.near = 0.2;
  group.add(shaft, halo, pool, glow);
  return group;
}

/** Radians that the crook comes toward the camera. */
const TURN = -0.5;

function lamp({ finishes, spot }: Set, isLit: boolean): Group {
  const group = assemble(solids(), finishes);
  const globe = new Mesh(
    new SphereGeometry(3, 48, 32),
    isLit
      ? new MeshBasicMaterial({ map: embers(), toneMapped: false })
      : new MeshStandardMaterial({ color: "#8fa3a4", roughness: 0.25 }),
  );
  globe.position.set(BELL.x, BELL.rim + 0.3, 0);
  // Cold light from behind, so that the iron stands out from the dark footer.
  const rim = new SpotLight("#9fd4ee", 26000, 0, 0.5, 0.6);
  rim.position.set(-70, 60, -50);
  rim.target.position.set(4, 24, 0);
  group.add(globe, rim, rim.target);
  if (isLit) group.add(light(spot));
  group.rotation.y = TURN;
  return group;
}

/** `FooterLamps` shows it in a frame of 5 by 7 that stands on the ground. */
const AWAY = 170;
const TALL = 54;
export const footerLamp = (isLit: boolean): Shoot => ({
  width: 500,
  height: 700,
  night: 0.35,
  view: {
    fieldOfView: (Math.atan(TALL / 2 / AWAY) * 360) / Math.PI,
    from: [7.5, 12, AWAY],
    at: [7.5, TALL / 2 - 0.5, 0],
  },
  build: (set) => ({ all: lamp(set, isLit) }),
});
