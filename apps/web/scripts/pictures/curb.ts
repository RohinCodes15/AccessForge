import {
  buildCurb,
  curbView,
  type CurbLook,
  type CurbOptions,
} from "@/components/scene/curb-models";
import { BARRIER_TYPES } from "@/lib/barriers";
import { together, type Shoot } from "./studio";

// A block of street with one barrier, at each stage of its repair (barriers/repair-stage.ts) and at
// each severity (report/SeverityPicture.tsx).

const [WIDTH, HEIGHT] = [640, 480];
const [YAW_DEG, PITCH_DEG] = [-32, -22];

const block = (look: CurbLook, options?: CurbOptions): Shoot => ({
  width: WIDTH,
  height: HEIGHT,
  night: 0.3,
  view: curbView(YAW_DEG, PITCH_DEG, WIDTH / HEIGHT),
  build: ({ finishes }) => ({ all: together(...buildCurb(finishes, look, options)) }),
});
const SEVERITIES = [1, 2, 3, 4, 5] as const;
const FIXED: readonly CurbLook[] = ["fixed_ramp", "fixed_walk"];

export const CURBS: Readonly<Record<string, Shoot>> = Object.fromEntries([
  ...BARRIER_TYPES.flatMap((type) => [
    [`curb-${type}`, block(type)],
    [`curb-${type}-planned`, block(type, { crew: "coming" })],
    ...SEVERITIES.map((level) => [`severity-${type}-${level}`, block(type, { level })]),
  ]),
  ...FIXED.flatMap((look) => [
    [`curb-${look}`, block(look)],
    [`curb-${look}-check`, block(look, { crew: "leaving" })],
  ]),
]);
