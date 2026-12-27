import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from "three";
import { clamp, snap } from "@/components/home/block-story";
import { CURB } from "@/components/home/story-path";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { CROSSINGS } from "./side-models";
import { buildTree } from "./street-greenery";
import { assemble, box, drawnTexture, post, type Finishes } from "./street-kit";

// What the side street adds when it tells the planner's story: the rank of every repair as a pin
// over its corner, the park across the road, and the hospital's ambulance.

const [, crossing] = CROSSINGS;
/** The corner whose ramp is missing comes first. The others are elsewhere in the neighbourhood. */
const RANKED = [
  { x: crossing!.from - 4, z: 0, foot: 20 },
  { x: CROSSINGS[0]!.from - 3, z: -66, foot: 0 },
  { x: 160, z: 108, foot: 0 },
  { x: crossing!.from + 6, z: -112, foot: 0 },
  { x: 266, z: 108, foot: 0 },
] as const;
const DROP = { length: 0.6, between: 0.22, from: 150, first: 0.5 } as const;
/** The last to land is the first in rank, after a moment of its own. */
const SUSPENSE_S = 0.35;
const RING = { length: 1.1, reach: 46 } as const;

export type Ranking = {
  readonly group: Group;
  /** Moves the pins for a moment, in or out. Returns whether any is still on its way. */
  readonly play: (seconds: number, sinceShown: number, isShown: boolean, angle: number) => boolean;
};

function rankPin(finishes: Finishes, rank: number): Group {
  const isFirst = rank === 1;
  const radius = isFirst ? 10 : 7.8;
  const middle = radius * 2.1;
  const color = isFirst ? STAGE_COLORS.lamp : "#dbe8ea";
  const facing = { turn: [Math.PI / 2, 0, 0], sides: 40 } as const;
  const pin = assemble(
    [
      post([radius * 0.62, 0.3, middle - radius * 0.7], [0, 0, 0], color, { sides: 24 }),
      post([radius, radius, 3.4], [0, middle, -1.7], color, facing),
    ],
    finishes,
  );
  const face = new Mesh(
    new PlaneGeometry(radius * 1.7, radius * 1.7),
    new MeshBasicMaterial({
      transparent: true,
      toneMapped: false,
      map: drawnTexture(128, 128, (pen) => {
        pen.fillStyle = "#fffaf0";
        pen.beginPath();
        pen.arc(64, 64, 62, 0, Math.PI * 2);
        pen.fill();
        pen.fillStyle = "#0b2530";
        pen.font = "800 84px 'Hubot Sans', 'Helvetica Neue', sans-serif";
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.fillText(String(rank), 64, 70);
      }),
    }),
  );
  face.position.set(0, middle, 1.9);
  pin.add(face);
  return pin;
}

/** The planner's answer: the other corners get their numbers, and then this one gets the 1. */
export function buildRanking(finishes: Finishes): Ranking {
  const group = new Group();
  const pins = RANKED.map(({ x, z, foot }, index) => {
    const pin = rankPin(finishes, index + 1);
    pin.position.set(x, foot, z);
    group.add(pin);
    const order = RANKED.length - 1 - index;
    const starts = DROP.first + order * DROP.between + (index ? 0 : SUSPENSE_S);
    return { pin, foot, starts, at: 0 };
  });
  const light = new MeshBasicMaterial({
    color: "#ffc45e",
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const ring = new Mesh(new RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), light);
  ring.position.set(RANKED[0].x, 0.9, 0);
  group.add(ring);
  return {
    group,
    play(seconds, sinceShown, isShown, angle) {
      let isBusy = false;
      for (const each of pins) {
        const { pin, foot, starts } = each;
        const goal = Number(isShown);
        if (each.at !== goal) isBusy = true;
        // Out they go all together.
        if (isShown && sinceShown < starts) continue;
        each.at = clamp(each.at + (isShown ? seconds : -seconds * 2) / DROP.length);
        pin.visible = each.at > 0;
        const fallen = snap(each.at);
        pin.position.y = foot + (isShown ? (1 - fallen) * DROP.from : 0);
        pin.scale.setScalar(Math.max(0.001, isShown ? 1 : each.at));
        pin.rotation.y = angle;
      }
      const landed = pins[0]!.starts + DROP.length * 0.6;
      const spread = isShown ? clamp((sinceShown - landed) / RING.length) : 0;
      ring.visible = spread > 0 && spread < 1;
      ring.scale.setScalar(4 + spread * RING.reach);
      light.opacity = 1 - spread;
      return isBusy || ring.visible;
    },
  };
}

/** The other side of the road, seen only once the camera has risen: a sidewalk and a park. */
export function buildFarSide(finishes: Finishes): Group {
  const near = 94;
  const [middle, width] = [180, 700];
  const group = assemble(
    [
      box([width, CURB, 30], [middle, -CURB, near + 15], "#6f8589", { finish: "paving" }),
      box([width, CURB + 0.2, 3], [middle, -CURB, near + 1.4], "#a3b3b3"),
      box([width, CURB, 240], [middle, -CURB, near + 150], "#24564a"),
      box([16, 0.4, 240], [228, 0, near + 150], "#b3a88f", { finish: "paving" }),
    ],
    finishes,
  );
  // None between the camera and the crossing, which is what the story is about.
  const spots = [
    [36, 150, 0.9],
    [70, 176, 1.1],
    [112, 212, 0.9],
    [196, 216, 0.8],
    [262, 210, 0.9],
    [322, 218, 0.8],
    [414, 160, 1.1],
  ] as const;
  spots.forEach(([x, z, size], index) => {
    const tree = buildTree(finishes, index, size);
    tree.group.position.set(x, 0, z);
    group.add(tree.group);
  });
  return group;
}

export type Ambulance = {
  readonly group: Group;
  /** From 0 to 1 through its answer: both lamps flash in turn. */
  readonly flash: (share: number) => void;
};

/** The hospital's ambulance, its nose toward +x. */
export function buildAmbulance(finishes: Finishes): Ambulance {
  const [white, red, dark] = ["#f4f6f2", "#e2654f", "#1b262b"];
  const wheels = [-9, 10].flatMap((x) =>
    [-6.6, 6.6].map((z) =>
      post([3, 3, 2.4], [x, 3, z - 1.2], dark, { turn: [Math.PI / 2, 0, 0], sides: 20 }),
    ),
  );
  const cross = (z: number) => [
    box([5.4, 1.8, 0.5], [-5, 10.6, z], red),
    box([1.8, 5.4, 0.5], [-5, 8.8, z], red),
  ];
  const group = assemble(
    [
      box([24, 15, 14], [-4, 2.6, 0], white, { bevel: 1.2 }),
      box([10, 10, 13.4], [11.6, 2.6, 0], white, { bevel: 1.6 }),
      box([4.4, 5, 13.8], [10.4, 7.2, 0], "#17303c", { bevel: 0.6, finish: "metal" }),
      box([31, 1.8, 14.3], [0, 5, 0], red),
      ...[-4.6, 4.6].map((z) =>
        box([0.7, 1.8, 2.4], [16.6, 5.4, z], "#fff1cf", { finish: "glow" }),
      ),
      ...cross(7),
      ...cross(-7),
      ...wheels,
    ],
    finishes,
  );
  const lamps = [-3.6, 3.6].map((z) => {
    const material = new MeshBasicMaterial({ color: "#ff4b3a", toneMapped: false });
    const lamp = new Mesh(box([3, 1.8, 3.4], [5, 17.6, z], "#ffffff").geometry, material);
    group.add(lamp);
    return material;
  });
  return {
    group,
    flash(share) {
      lamps.forEach(({ color }, side) => {
        const isOn = share > 0 && Math.sin(share * Math.PI * 14 + side * Math.PI) > 0;
        color.set(side ? "#5fa8ff" : "#ff4b3a").multiplyScalar(isOn ? 1.6 : 0.55);
      });
    },
  };
}
