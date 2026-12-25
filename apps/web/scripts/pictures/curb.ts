import { DEFAULT_PITCH_DEG, DEFAULT_YAW_DEG } from "@/components/barriers/curb-cutaway";
import { buildCurb, curbView, type CurbLook } from "@/components/scene/curb-models";
import { BARRIER_TYPES } from "@/lib/barriers";
import { together, type Shoot } from "./studio";

// The block of the barrier details as it stands before anyone turns it, for computers without 3D
// and for the time until the live one is there.

const [WIDTH, HEIGHT] = [640, 480];
const LOOKS: readonly CurbLook[] = [...BARRIER_TYPES, "fixed_ramp", "fixed_walk"];

export const CURBS: Readonly<Record<string, Shoot>> = Object.fromEntries(
  LOOKS.map((look) => [
    `curb-${look}`,
    {
      width: WIDTH,
      height: HEIGHT,
      night: 0.3,
      view: curbView(DEFAULT_YAW_DEG, DEFAULT_PITCH_DEG, WIDTH / HEIGHT),
      build: ({ finishes }) => ({ all: together(...buildCurb(finishes, look)) }),
    },
  ]),
);
