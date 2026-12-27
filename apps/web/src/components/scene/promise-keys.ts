import { Group, MathUtils, Mesh, MeshBasicMaterial, Path, Shape, ShapeGeometry } from "three";
import { HOUSES, type Act, type Examples } from "@/components/about/promise-state";
import {
  DARK,
  during,
  flat,
  FONT,
  INK,
  isOn,
  popped,
  reach,
  type Kit,
  type Station,
} from "./step-models";
import { buildHomes, type Block } from "./street-homes";
import { assemble, box, drawnTexture, type Finishes } from "./street-kit";

// The second promise: Tab moves the ring from house to house, and Enter switches the lights.

/** The blue of the ring that this site draws around whatever has the focus, on its dark stages. */
const FOCUS = "#a9ccff";
const SIZE = 0.36;
const BLOCK = { width: 76, depth: 56, height: 92 } as const;
const HOUSES_AT = { x: [-26, 8, 42], z: -12 } as const;
const BLOCKS: readonly Block[] = [
  { ...BLOCK, style: 0, roof: 0 },
  { ...BLOCK, style: 5, roof: 1 },
  { ...BLOCK, style: 3, roof: 2 },
].map((block) => ({ ...block, x: -BLOCK.width / 2, y: -BLOCK.depth / 2 }));
const RING = { wide: 33, tall: 47, round: 5, thick: 1.5, z: 4 } as const;
const KEYS = [
  { word: "Tab", x: -6, wide: 22 },
  { word: "Enter", x: 26, wide: 30 },
] as const;
const KEY_Z = 28;
/** Seconds after its lamp struck, the ring goes past every house once to show the way. */
const SHOWS_FROM = 1.7;
const SHOWS_EACH = 0.75;

function outline(target: Shape | Path, wide: number, tall: number, round: number) {
  const [x, y] = [wide / 2, tall / 2];
  target.moveTo(-x + round, -y);
  target.lineTo(x - round, -y).quadraticCurveTo(x, -y, x, -y + round);
  target.lineTo(x, y - round).quadraticCurveTo(x, y, x - round, y);
  target.lineTo(-x + round, y).quadraticCurveTo(-x, y, -x, y - round);
  target.lineTo(-x, -y + round).quadraticCurveTo(-x, -y, -x + round, -y);
}

function buildFocus() {
  const { wide, tall, round, thick } = RING;
  const shape = new Shape();
  outline(shape, wide, tall, round);
  const hole = new Path();
  outline(hole, wide - thick * 2, tall - thick * 2, round - thick);
  shape.holes.push(hole);
  const ring = new Mesh(
    new ShapeGeometry(shape, 8),
    new MeshBasicMaterial({ color: FOCUS, toneMapped: false }),
  );
  ring.position.set(HOUSES_AT.x[0], tall / 2 - 1, RING.z);
  return ring;
}

function buildKey(finishes: Finishes, { word, x, wide }: (typeof KEYS)[number]) {
  const [px, tall] = [16, 13];
  const face = flat(
    drawnTexture(wide * px, tall * px, (pen) => {
      pen.fillStyle = DARK;
      pen.font = `800 ${7.6 * px}px ${FONT}`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(word, (wide * px) / 2, (tall * px) / 2 + 4);
    }),
    wide,
    tall,
  );
  face.rotation.x = -Math.PI / 2;
  face.position.y = 6.3;
  const cap = assemble([box([wide, 6, 14], [0, 0, 0], INK, { bevel: 1.6 })], finishes);
  const target = reach([wide + 2, 9, 17]);
  cap.add(face, target);
  const key = assemble([box([wide + 3, 2, 17], [0, 0, 0], "#31454d", { bevel: 0.8 })], finishes);
  key.add(cap);
  key.position.set(x, 3.4, KEY_Z);
  // Towards the reader, so that the word on it can be read.
  key.rotation.x = 0.42;
  return { key, cap, target, pressed: 60, hover: 0 };
}

export function buildKeys({ finishes }: Kit, onAct: (act: Act) => void): Station<Examples> {
  const group = new Group();
  const homes = buildHomes(finishes, BLOCKS);
  const targets = homes.groups.map((home, index) => {
    const target = reach([BLOCK.width, BLOCK.height, BLOCK.depth]);
    home.position.set(HOUSES_AT.x[index]!, 0, HOUSES_AT.z);
    home.add(target);
    return target;
  });
  const ring = buildFocus();
  const [tab, enter] = KEYS.map((key) => buildKey(finishes, key)) as [
    ReturnType<typeof buildKey>,
    ReturnType<typeof buildKey>,
  ];
  group.add(...homes.groups, ring, tab.key, enter.key);

  let state: Examples | null = null;
  /** How far the light has gone through each house, from 0 to 1. */
  const glow = HOUSES.map(() => 0);
  let shownStep = -1;
  let hovered: number | "tab" | "enter" | null = null;

  function light(seconds: number): void {
    const before = glow.join();
    glow.forEach((share, index) => {
      const goal = state?.lit[index] ? 1 : 0;
      glow[index] = MathUtils.clamp(share + Math.sign(goal - share) * seconds * 1.3, 0, 1);
    });
    // Window after window, in no order that anyone could name.
    if (glow.join() !== before || seconds > 1)
      homes.light((home, pane) => during(glow[home]! * 1.4, ((pane * 7) % 11) / 11, 1.4), []);
  }

  function pressKey(key: typeof tab, isHovered: boolean, seconds: number): void {
    key.pressed += seconds;
    key.hover = MathUtils.damp(key.hover, isHovered ? 1 : 0, 14, seconds);
    key.cap.position.y = 2 - Math.sin(during(key.pressed, 0, 0.32) * Math.PI) * 3.4 + key.hover;
  }

  return {
    group,
    pictures: [],
    show(examples, isSudden) {
      if (state && !isSudden) {
        if (examples.tabs > state.tabs) tab.pressed = 0;
        if (examples.presses > state.presses) enter.pressed = 0;
      }
      state = examples;
    },
    play(seconds, time) {
      homes.groups.forEach((home, index) =>
        home.scale.setScalar(
          SIZE * popped(time, 0.3 + index * 0.14, 0.7) * (hovered === index ? 1.03 : 1),
        ),
      );
      const step = Math.floor((time - SHOWS_FROM) / SHOWS_EACH) + 1;
      if (state?.focused === null && step !== shownStep && step > 0 && step < HOUSES.length)
        tab.pressed = 0;
      shownStep = step;
      const goal = state?.focused ?? MathUtils.clamp(step, 0, HOUSES.length - 1);
      const x = HOUSES_AT.x[goal]!;
      ring.position.x = MathUtils.damp(ring.position.x, x, 13, seconds);
      const [there, away] = [popped(time, 1), Math.min(1, Math.abs(x - ring.position.x) / 34)];
      // It stretches on its way, like something that hurries.
      ring.scale.set(there * (1 + away * 0.22), there * (1 - away * 0.1), 1);
      light(time > 0.9 ? seconds : 0);
      [tab, enter].forEach((key, index) =>
        key.key.scale.setScalar(popped(time, 0.7 + index * 0.12)),
      );
      pressKey(tab, hovered === "tab", seconds);
      pressKey(enter, hovered === "enter", seconds);
    },
    point(sight) {
      if (isOn(sight, tab.target)) hovered = "tab";
      else if (isOn(sight, enter.target)) hovered = "enter";
      else {
        const index = targets.findIndex((target) => isOn(sight, target));
        hovered = index < 0 ? null : index;
      }
      return hovered === null ? "" : "pointer";
    },
    press() {},
    release() {
      if (hovered === "tab") onAct({ kind: "tab" });
      else if (hovered !== null)
        onAct({
          kind: "press",
          index: hovered === "enter" ? (state?.focused ?? HOUSES.length - 1) : hovered,
        });
    },
    cancel() {
      hovered = null;
    },
  };
}
