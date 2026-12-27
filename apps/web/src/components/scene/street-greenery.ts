import {
  AdditiveBlending,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  type CanvasTexture,
} from "three";
import { seededRandom } from "@/lib/random";
import { assemble, ball, bar, box, lump, post, type Finishes } from "./street-kit";

// Trees that sway, street lamps that come on as the route reaches them, and the park's fountain.

const LEAVES = ["#2f7a5c", "#38885f", "#4a9b6a", "#2b6f58", "#5dab72"] as const;

export type Tree = {
  readonly group: Group;
  readonly crown: Group;
  readonly height: number;
};
/** Where each tree stands, and its size. The one by the slab is the one whose root lifted it. */
const TREES = [
  [366, 124, 0.9],
  [318, 336, 0.95],
  [340, 398, 1.15],
  [452, 304, 1],
  [402, 452, 1.25],
  [486, 384, 1.1],
  [330, 470, 1.2],
  [522, 146, 1],
  [560, 146, 0.95],
  [22, 156, 0.9],
  [-30, 156, 1],
  [178, 470, 1.05],
  [300, -80, 1.1],
  [186, -110, 1.05],
  [12, 20, 0.9],
  [420, 20, 1],
  [530, 60, 1.15],
] as const;

export function buildTree(finishes: Finishes, index: number, size: number): Tree {
  const random = seededRandom(index + 40);
  const trunk = assemble(
    [
      post([1.3, 2.4, 19], [0, 0, 0], "#6d4c38", { sides: 9 }),
      bar([0, 12, 0], [6, 21, 2], 1.5, "#6d4c38"),
      bar([0, 11, 0], [-5, 20, -3], 1.4, "#6d4c38"),
    ],
    finishes,
  );
  const lumps = Array.from({ length: 13 }, (_, at) => {
    const [angle, ring] = [at * 2.4 + random() * 0.6, at > 9 ? random() * 3 : 7 + random() * 3.4];
    return lump(
      at > 9 ? 7.4 + random() * 2 : 5 + random() * 2.4,
      [Math.cos(angle) * ring, (at > 9 ? 12 : 1) + random() * 8, Math.sin(angle) * ring],
      LEAVES[Math.floor(random() * LEAVES.length)]!,
      index * 9 + at,
    );
  });
  const crown = assemble(lumps, finishes);
  crown.position.y = 20;
  const group = new Group();
  group.add(trunk, crown);
  group.scale.setScalar(size);
  return { group, crown, height: 46 * size };
}

export function buildTrees(finishes: Finishes): readonly Tree[] {
  return TREES.map(([x, z, size], index) => {
    const tree = buildTree(finishes, index, size);
    tree.group.position.set(x, 0.3, z);
    return tree;
  });
}

export type Lamp = {
  readonly group: Group;
  readonly at: number;
  readonly shine: (share: number) => void;
};
/** Where each lamp stands, the share of the trip that lights it, and which way its arm points. */
const LAMPS = [
  { x: 154, z: 284, at: 0.24, turn: 0 },
  { x: 195, z: 346, at: 0.14, turn: Math.PI },
  { x: 150, z: 134, at: 0.46, turn: 0 },
  { x: 342, z: 126, at: 0.74, turn: -Math.PI / 2 },
  { x: 392, z: 168, at: 0.88, turn: Math.PI / 2 },
] as const;

/** `ground` is how high its light falls, just over what it stands on. */
export function buildLamp(finishes: Finishes, glow: CanvasTexture, ground = 0.9): Omit<Lamp, "at"> {
  const iron = "#2c444c";
  const group = assemble(
    [
      post([2.4, 3, 2], [0, 0, 0], iron, { sides: 12 }),
      post([1.5, 2, 5], [0, 2, 0], iron, { sides: 12 }),
      post([0.75, 1.05, 40], [0, 6, 0], iron, { sides: 10 }),
      ball(1.4, [0, 46.4, 0], iron),
      bar([0, 43, 0], [7, 46.5, 0], 0.9, iron),
      bar([7, 46.5, 0], [10, 45, 0], 0.9, iron),
      post([0.6, 3.6, 3], [10, 42.6, 0], iron, { sides: 14 }),
    ],
    finishes,
  );
  const bulb = new MeshStandardMaterial({ color: "#6d7b78", emissive: "#ffc65c" });
  const globe = new Mesh(new SphereGeometry(2.5, 14, 10), bulb);
  globe.position.set(10, 41.6, 0);
  const sheen = new MeshBasicMaterial({
    map: glow,
    color: "#ffb347",
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const pool = new Mesh(new PlaneGeometry(120, 120).rotateX(-Math.PI / 2), sheen);
  pool.position.set(10, ground, 0);
  const light = new PointLight("#ffbe62", 0, 130, 1.4);
  light.position.set(10, 38, 0);
  group.add(globe, pool, light);
  return {
    group,
    shine(share) {
      bulb.emissiveIntensity = 0.12 + share * 2.6;
      sheen.opacity = share * 0.5;
      light.intensity = share * 900;
    },
  };
}

export function buildLamps(finishes: Finishes, glow: CanvasTexture): readonly Lamp[] {
  return LAMPS.map(({ x, z, at, turn }) => {
    const lamp = buildLamp(finishes, glow);
    lamp.group.position.set(x, 0, z);
    lamp.group.rotation.y = turn;
    return { ...lamp, at };
  });
}

export type Fountain = {
  readonly group: Group;
  readonly flow: (time: number, height: number) => void;
};
const DROPS = 130;

export function buildFountain(finishes: Finishes): Fountain {
  const stone = "#cfd6d0";
  const group = assemble(
    [
      post([19, 20, 5], [0, 0.4, 0], stone, { sides: 32 }),
      post([20.4, 20.4, 1.4], [0, 5, 0], "#e4e8e2", { sides: 32 }),
      post([16.6, 16.6, 0.4], [0, 6.3, 0], "#3aa3b8", { sides: 32, finish: "metal" }),
      post([1.8, 3, 9], [0, 5, 0], stone),
      post([8, 2.4, 2.6], [0, 13, 0], stone, { sides: 24 }),
      post([7, 7, 0.3], [0, 15.5, 0], "#58bfd0", { sides: 24, finish: "metal" }),
      // Two benches to watch it from.
      ...[-30, 30].flatMap((x) => [
        box([5, 0.9, 20], [x, 4, 0], "#a56f45", { bevel: 0.3 }),
        box([0.9, 5, 20], [x + Math.sign(x) * 2.6, 5.4, 0], "#a56f45", { bevel: 0.3 }),
        ...[-8, 8].map((z) => box([4.4, 4, 1], [x, 0.4, z], "#2c444c")),
      ]),
    ],
    finishes,
  );
  group.position.set(388, 0, 342);
  const drops = new InstancedMesh(
    new SphereGeometry(0.55, 6, 5),
    new MeshBasicMaterial({ color: "#c9f3fa", transparent: true, opacity: 0.85 }),
    DROPS,
  );
  drops.frustumCulled = false;
  group.add(drops);
  const random = seededRandom(5);
  const jets = Array.from({ length: DROPS }, () => ({
    angle: random() * Math.PI * 2,
    reach: 8 + random() * 5,
    offset: random(),
  }));
  const matrix = new Matrix4();
  return {
    group,
    flow(time, height) {
      jets.forEach(({ angle, reach, offset }, index) => {
        const share = (time * 0.75 + offset) % 1;
        const up = 16 + 4 * height * share * (1 - share) - share * 9.6;
        const out = reach * share;
        matrix.makeTranslation(Math.cos(angle) * out, up, Math.sin(angle) * out);
        drops.setMatrixAt(index, matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
