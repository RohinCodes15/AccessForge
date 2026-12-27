import { Color, Mesh, MeshStandardMaterial, type Group, type Object3D } from "three";
import { buildRider } from "@/components/scene/street-movers";
import { walkerBody, walkerLeg } from "@/components/scene/street-walker";
import { footerLamp } from "./lamp";
import type { Set, Shoot } from "./studio";

// Small figures that the pages move by themselves: people seen from the side, in parts that turn,
// and a street lamp, off and on.

/** `Traveler` draws in a frame of 96 by 130 whose origin, on the ground, is 30 in and 124 down. */
const FRAME = { width: 96, height: 130, left: -30, top: -124 } as const;
/** Units of that frame in one unit of the models. */
const SCALE = 4;
const SHARP = 4;
const AWAY = 400;

/** Straight from the side, so that parts drawn apart fit together again. */
function sideOn(
  frame: {
    readonly width: number;
    readonly height: number;
    readonly x: number;
    readonly y: number;
  },
  build: (set: Set) => Object3D,
): Shoot {
  const [x, y] = [frame.x / SCALE, -frame.y / SCALE];
  const tall = frame.height / SCALE;
  return {
    width: frame.width * SHARP,
    height: frame.height * SHARP,
    night: 0.1,
    view: {
      fieldOfView: (Math.atan(tall / 2 / AWAY) * 360) / Math.PI,
      from: [x, y, AWAY],
      at: [x, y, 0],
    },
    build: (set) => ({ all: build(set) }),
  };
}
const whole = {
  width: FRAME.width,
  height: FRAME.height,
  x: FRAME.left + FRAME.width / 2,
  y: FRAME.top + FRAME.height / 2,
};
/** The near wheel's middle and size in the frame, as `Traveler` places it. */
export const WHEEL = { x: -6, y: -23.5, size: 52 } as const;

/** The rider, facing right: the near wheel alone, or everything but the wheels. */
function rider({ finishes }: Set, showsWheel: boolean): Group {
  const { group, roll } = buildRider(finishes);
  roll(0, false);
  const parts = group.children[0]!.children;
  parts.forEach(
    (part, index) => (part.visible = showsWheel ? index === 1 : index !== 1 && index !== 2),
  );
  group.traverse((part) => {
    // Light tyres: these figures travel over dark panels.
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial)
      if (part.material.color.equals(new Color("#1b262b"))) part.material.color.set("#cfdad8");
  });
  group.rotation.y = Math.PI / 2;
  return group;
}

export const FIGURES: Readonly<Record<string, Shoot>> = {
  "rider-body": sideOn(whole, (set) => rider(set, false)),
  "rider-wheel": sideOn({ width: WHEEL.size, height: WHEEL.size, x: WHEEL.x, y: WHEEL.y }, (set) =>
    rider(set, true),
  ),
  "walker-body": sideOn(whole, (set) => walkerBody(set.finishes, false)),
  "walker-cane": sideOn(whole, (set) => walkerBody(set.finishes, true)),
  "walker-leg-front": sideOn(whole, (set) => walkerLeg(set.finishes, true)),
  "walker-leg-back": sideOn(whole, (set) => walkerLeg(set.finishes, false)),
  "lamp-off": footerLamp(false),
  "lamp-on": footerLamp(true),
};
