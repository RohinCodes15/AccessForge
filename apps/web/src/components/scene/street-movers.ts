import {
  AdditiveBlending,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  BoxGeometry,
  type CanvasTexture,
} from "three";
import { LANES, type Signals } from "@/components/home/street-traffic";
import { seededRandom } from "@/lib/random";
import { assemble, ball, bar, box, post, type Finishes, type Part } from "./street-kit";
import { BOOK_COLORS, LIBRARY_DOOR } from "./street-library";
import { CHIMNEY } from "./street-homes";

// Everything that travels: the person making the trip, cars, signals, smoke, books, and the bits
// that fly when something is knocked.

const WHEEL_RADIUS = 4.4;

export type Rider = {
  readonly group: Group;
  /** Turns the wheels by the distance rolled, and the arms with them. */
  readonly roll: (distance: number, isMoving: boolean) => void;
  readonly wave: (share: number) => void;
};

function wheel(finishes: Finishes, x: number): Group {
  const spokes = Array.from({ length: 6 }, (_, index) => {
    const angle = (index / 6) * Math.PI;
    const [dy, dz] = [Math.cos(angle) * WHEEL_RADIUS, Math.sin(angle) * WHEEL_RADIUS];
    return bar([0, -dy, -dz], [0, dy, dz], 0.22, "#e8f0ee", { finish: "metal" });
  });
  const group = assemble([...spokes, ball(0.8, [0, 0, 0], "#ffb93b")], finishes);
  const tyre = new Mesh(
    new TorusGeometry(WHEEL_RADIUS, 0.5, 8, 28).rotateY(Math.PI / 2),
    new MeshStandardMaterial({ color: "#1b262b", roughness: 0.8 }),
  );
  const rim = new Mesh(
    new TorusGeometry(WHEEL_RADIUS - 0.8, 0.2, 6, 28)
      .rotateY(Math.PI / 2)
      .translate(x < 0 ? -0.8 : 0.8, 0, 0),
    new MeshStandardMaterial({ color: "#e8f0ee", metalness: 0.7, roughness: 0.3 }),
  );
  tyre.castShadow = true;
  group.add(tyre, rim);
  group.position.set(x, WHEEL_RADIUS + 0.5, -1.2);
  return group;
}

/** Someone in a wheelchair, facing along z. Drawn a little larger than life, so they can be found. */
export function buildRider(finishes: Finishes): Rider {
  const [skin, coat, jeans, frame] = ["#b8795a", "#ffb93b", "#3e5f86", "#31454d"];
  const legs = [-1.4, 1.4].flatMap((x) => [
    bar([x, 8, -1.6], [x, 8, 4], 2.3, jeans),
    bar([x, 8, 4], [x, 2.6, 5.4], 2, jeans),
    ball(1.15, [x, 8, 4], jeans),
    box([2, 1.4, 3.6], [x, 1.2, 6.2], "#f4ead6", { bevel: 0.5 }),
  ]);
  const chair: readonly Part[] = [
    box([7, 1, 7], [0, 6, 0], frame, { bevel: 0.4 }),
    box([7, 8, 0.9], [0, 7, -3.6], frame, { bevel: 0.4 }),
    ...[-3.3, 3.3].flatMap((x) => [
      bar([x, 6, 3], [x, 1, 6], 0.6, "#e8f0ee", { finish: "metal" }),
      bar([x, 14.6, -3.8], [x, 14.2, -6], 0.8, frame),
      post([1.1, 1.1, 0.8], [x + 0.4, 1.1, 4.6], "#1b262b", { turn: [0, 0, Math.PI / 2] }),
    ]),
    box([7, 0.6, 3], [0, 0.8, 6.4], frame),
  ];
  const person: readonly Part[] = [
    ...legs,
    post([2.5, 2.2, 7], [0, 8, -1.4], coat, { sides: 14 }),
    ball(2.5, [0, 14.8, -1.4], coat),
    post([1.5, 1.7, 1.2], [0, 16.8, -1.4], "#e2654f"),
    ball(2.35, [0, 19.8, -1.2], skin),
    ball(2.5, [0, 20.4, -1.75], "#2e1f1b"),
    ball(1.2, [0, 22.6, -2.8], "#2e1f1b"),
  ];
  const body = assemble([...chair, ...person], finishes);
  const wheels = [-4.6, 4.6].map((x) => wheel(finishes, x));
  const arms = [-1, 1].map((side) => {
    const arm = assemble(
      [
        bar([0, 0, 0], [side * 1.2, -3.8, -0.8], 1.6, coat),
        bar([side * 1.2, -3.8, -0.8], [side * 1.4, -6.2, 2], 1.4, coat),
        ball(0.95, [side * 1.4, -6.3, 2.2], skin),
      ],
      finishes,
    );
    arm.position.set(side * 2.9, 14.6, -1.4);
    return arm;
  });
  const group = new Group();
  const scaled = new Group();
  scaled.add(body, ...wheels, ...arms);
  scaled.scale.setScalar(1.2);
  group.add(scaled);
  return {
    group,
    roll(distance, isMoving) {
      wheels.forEach((each) => each.rotation.set(distance / (WHEEL_RADIUS * 1.2), 0, 0));
      const push = isMoving ? Math.sin(distance / 5.5) * 0.45 : 0.1;
      arms.forEach((arm) => arm.rotation.set(-push, 0, 0));
    },
    wave(share) {
      const arm = arms[1]!;
      if (share <= 0) return;
      const up = Math.sin(Math.min(1, share * 4) * (Math.PI / 2)) * Math.min(1, (1 - share) * 4);
      arm.rotation.set(-2.6 * up, 0, Math.sin(share * 26) * 0.35 * up);
    },
  };
}

const CAR_COLORS = ["#e2654f", "#ffb93b", "#4fae9b", "#dfe8e4", "#5d8fd1", "#a86fb0"] as const;
export type CarModel = { readonly group: Group; readonly flash: (share: number) => void };

export function buildCar(finishes: Finishes, index: number, glow: CanvasTexture): CarModel {
  const color = CAR_COLORS[index % CAR_COLORS.length]!;
  const wheels = [-11, 11].flatMap((z) =>
    [-1, 1].flatMap((side) => [
      post([3.4, 3.4, 2.4], [side * 7.6 + 1.2, 3.4, z], "#141d21", { turn: [0, 0, Math.PI / 2] }),
      post([1.9, 1.9, 2.6], [side * 7.6 + 1.3, 3.4, z], "#c9d6d8", {
        turn: [0, 0, Math.PI / 2],
        finish: "metal",
      }),
    ]),
  );
  const group = assemble(
    [
      box([17, 7, 38], [0, 2.6, 0], color, { bevel: 2.4 }),
      box([15, 7.4, 20], [0, 8, -2], "#17303c", { bevel: 2.6, finish: "metal" }),
      box([13.6, 1.4, 16], [0, 14.6, -2], color, { bevel: 0.6 }),
      ...[-7, 3].map((z) => box([15.3, 6.4, 1.2], [0, 8.4, z], color)),
      box([17.4, 1.8, 2], [0, 3, 18.2], "#c9d6d8", { bevel: 0.6, finish: "metal" }),
      box([17.4, 1.8, 2], [0, 3, -18.2], "#c9d6d8", { bevel: 0.6, finish: "metal" }),
      ...[-5.8, 5.8].flatMap((x) => [
        box([3.4, 2.2, 0.8], [x, 5.8, 18.8], "#fff1cf", { finish: "glow" }),
        box([3.4, 1.8, 0.8], [x, 6, -19], "#ff4b3a", { finish: "glow" }),
      ]),
      ...wheels,
    ],
    finishes,
  );
  const beam = new MeshBasicMaterial({
    map: glow,
    color: "#ffe2a6",
    transparent: true,
    opacity: 0.4,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const beams = new Mesh(new PlaneGeometry(30, 62).rotateX(-Math.PI / 2), beam);
  beams.position.set(0, 0.5, 42);
  group.add(beams);
  return { group, flash: (share) => (beam.opacity = 0.4 + share * 0.6) };
}

/** The way a car in each lane faces, turned about the vertical from z. */
export const headingOf = (lane: number) => {
  const { axis, direction } = LANES[lane]!;
  if (axis === "x") return (direction * Math.PI) / 2;
  return direction > 0 ? 0 : Math.PI;
};

export type SignalPost = { readonly group: Group; readonly show: (isGreen: Signals) => void };

export function buildSignal(finishes: Finishes): SignalPost {
  const iron = "#22363e";
  const group = assemble(
    [
      post([2.2, 2.8, 2], [0, 0, 0], iron, { sides: 12 }),
      post([1, 1.2, 38], [0, 1, 0], iron, { sides: 10 }),
      box([5.4, 14, 4], [0, 24, 3], iron, { bevel: 0.7 }),
      box([4, 14, 5.4], [3, 24, 0], iron, { bevel: 0.7 }),
    ],
    finishes,
  );
  const lens = (axis: "x" | "y", y: number, color: string) => {
    const material = new MeshBasicMaterial({ color, toneMapped: false });
    const mesh = new Mesh(new SphereGeometry(1.5, 12, 8), material);
    mesh.position.set(axis === "x" ? 5 : 0, y, axis === "x" ? 0 : 5);
    group.add(mesh);
    return { material, on: new Color(color), off: new Color(color).multiplyScalar(0.13) };
  };
  const heads = (["x", "y"] as const).map((axis) => ({
    axis,
    red: lens(axis, 34, "#ff5a45"),
    green: lens(axis, 27.4, "#4ff0a0"),
  }));
  group.position.set(304, 0, 274);
  return {
    group,
    show(isGreen) {
      heads.forEach(({ axis, red, green }) => {
        red.material.color.copy(isGreen[axis] ? red.off : red.on);
        green.material.color.copy(isGreen[axis] ? green.on : green.off);
      });
    },
  };
}

export type Smoke = {
  readonly mesh: InstancedMesh;
  readonly drift: (time: number, puff: number) => void;
};
const PUFFS = 9;

export function buildSmoke(): Smoke {
  const mesh = new InstancedMesh(
    new SphereGeometry(3, 10, 8),
    new MeshStandardMaterial({
      color: "#b9cdd2",
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
    PUFFS,
  );
  mesh.frustumCulled = false;
  const matrix = new Matrix4();
  return {
    mesh,
    drift(time, puff) {
      for (let index = 0; index < PUFFS; index += 1) {
        const share = (time * 0.16 + index / PUFFS) % 1;
        const size = (0.35 + share * 1.5) * (1 + puff) * Math.min(1, (1 - share) * 3);
        matrix.makeScale(size, size, size);
        matrix.setPosition(
          CHIMNEY.x - share * 16 + Math.sin(share * 9 + index) * 2,
          CHIMNEY.y + share * 46,
          CHIMNEY.z - share * 8,
        );
        mesh.setMatrixAt(index, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export type Books = { readonly group: Group; readonly fly: (share: number) => void };
const BOOKS = 14;

/** Books that spiral out of the library doors and flap home again. */
export function buildBooks(finishes: Finishes): Books {
  const group = new Group();
  const books = Array.from({ length: BOOKS }, (_, index) => {
    const color = BOOK_COLORS[index % BOOK_COLORS.length]!;
    const covers = [-1, 1].map((side) =>
      assemble(
        [
          box([4.6, 0.35, 6.4], [side * 2.3, 0, 0], color, { bevel: 0.1 }),
          box([4.2, 0.5, 5.8], [side * 2.2, 0.3, 0], "#fff6e2"),
        ],
        finishes,
      ),
    );
    const book = new Group();
    book.add(...covers);
    group.add(book);
    return { book, covers };
  });
  group.visible = false;
  return {
    group,
    fly(share) {
      group.visible = share > 0 && share < 1;
      if (!group.visible) return;
      books.forEach(({ book, covers }, index) => {
        const own = Math.min(1, Math.max(0, share * 1.5 - (index / BOOKS) * 0.5));
        const out = Math.sin(own * Math.PI);
        const angle = own * 7 + index * 0.9;
        book.position.set(
          LIBRARY_DOOR.x + Math.cos(angle) * out * 34,
          LIBRARY_DOOR.y + out * (30 + (index % 5) * 9),
          LIBRARY_DOOR.z + out * 34 + Math.sin(angle) * out * 20,
        );
        book.rotation.set(0.35, -angle, 0);
        book.scale.setScalar(Math.max(0.001, Math.min(1, out * 3) * 1.15));
        const flap = 0.35 + Math.sin(own * 46 + index) * 0.55;
        covers.forEach((cover, side) => cover.rotation.set(0, 0, side ? flap : -flap));
      });
    },
  };
}

const BITS = 220;
type Bit = {
  readonly from: Vector3;
  readonly push: Vector3;
  readonly born: number;
  readonly life: number;
  readonly fall: number;
  readonly size: number;
};
export type Burst = {
  readonly at: Vector3;
  readonly count: number;
  readonly colors: readonly string[];
  readonly spread: number;
  readonly up: number;
  /** How fast it comes down: leaves drift, grit drops. */
  readonly fall: number;
};
export type Bits = {
  readonly mesh: InstancedMesh;
  readonly burst: (burst: Burst, now: number) => void;
  readonly move: (now: number) => void;
};

export function buildBits(): Bits {
  const mesh = new InstancedMesh(
    new BoxGeometry(1.7, 0.4, 1.3),
    new MeshStandardMaterial({ roughness: 0.8 }),
    BITS,
  );
  mesh.frustumCulled = false;
  const random = seededRandom(77);
  const bits: (Bit | null)[] = Array.from({ length: BITS }, () => null);
  const [matrix, place, turn, size] = [
    new Matrix4(),
    new Vector3(),
    new Quaternion(),
    new Vector3(),
  ];
  const axis = new Vector3(0.5, 0.7, 0.5).normalize();
  let next = 0;
  bits.forEach((_, index) => mesh.setColorAt(index, new Color("#ffffff")));
  return {
    mesh,
    burst({ at, count, colors, spread, up, fall }, now) {
      for (let index = 0; index < count; index += 1) {
        const angle = random() * Math.PI * 2;
        const speed = spread * (0.35 + random());
        bits[next] = {
          from: at
            .clone()
            .add(
              new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(
                spread * 0.5,
              ),
            ),
          push: new Vector3(
            Math.cos(angle) * speed,
            up * (0.5 + random()),
            Math.sin(angle) * speed,
          ),
          born: now,
          life: 1.1 + random() * 1.1,
          fall,
          size: 0.7 + random() * 0.8,
        };
        mesh.setColorAt(next, new Color(colors[Math.floor(random() * colors.length)]!));
        next = (next + 1) % BITS;
      }
      mesh.instanceColor!.needsUpdate = true;
    },
    move(now) {
      bits.forEach((bit, index) => {
        const age = bit ? now - bit.born : 0;
        if (!bit || age > bit.life) {
          mesh.setMatrixAt(index, matrix.makeScale(0, 0, 0));
          return;
        }
        place.copy(bit.push).multiplyScalar(age).add(bit.from);
        place.y = Math.max(0.5, place.y - bit.fall * age * age);
        turn.setFromAxisAngle(axis, age * 7 + index);
        size.setScalar(bit.size * Math.min(1, (bit.life - age) * 3));
        mesh.setMatrixAt(index, matrix.compose(place, turn, size));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
