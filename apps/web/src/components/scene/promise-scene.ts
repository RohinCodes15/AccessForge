import type { Act, Examples } from "@/components/about/promise-state";
import { createLampWalk, type LampWalk, type View } from "./lamp-walk";
import { buildForm } from "./promise-form";
import { buildKeys } from "./promise-keys";
import { buildListedMap } from "./promise-map";
import { buildRide } from "./promise-ride";
import { buildSigns } from "./promise-signs";

// The five promises of the accessibility page: each stands under a lamp as something to try.

export type PromiseScene = LampWalk<Examples>;

/** Close enough together for the moon's shadows to reach all five. */
const SPACING = 190;
const VIEWS: readonly View[] = [
  { angle: 0.2, elevation: 0.5, x: 1, y: 25, wide: 120, tall: 104 },
  { angle: 0.12, elevation: 0.34, x: 3, y: 22, wide: 126, tall: 90 },
  { angle: 0.1, elevation: 0.14, x: 3, y: 28, wide: 126, tall: 88 },
  { angle: 0.24, elevation: 0.24, x: 1, y: 24, wide: 122, tall: 86 },
  { angle: 0.1, elevation: 0.18, x: 3, y: 27, wide: 126, tall: 88 },
];

export const createPromiseScene = (
  canvas: HTMLCanvasElement,
  {
    onAct,
    ...options
  }: {
    readonly isStill: boolean;
    readonly onSettled: () => void;
    /** Tells what the reader did in the picture. */
    readonly onAct: (act: Act) => void;
  },
): Promise<PromiseScene> =>
  createLampWalk(canvas, {
    ...options,
    views: VIEWS,
    spacing: SPACING,
    builders: [buildListedMap, buildKeys, buildSigns, buildRide, buildForm].map(
      (build) => (kit) => build(kit, onAct),
    ),
  });
