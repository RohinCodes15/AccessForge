import { SUBJECTS, type Act, type Story } from "@/components/home/how-it-works";
import { createLampWalk, type LampWalk } from "./lamp-walk";
import { buildPlan } from "./step-plan";
import { buildReport } from "./step-report";
import { buildVerify } from "./step-verify";

// The three stations of "how it works".

export type StepScene = LampWalk<Story>;
type Options = {
  /** The words of each step. On a phone they lie over the lower part of the picture. */
  readonly panels: readonly Element[];
  readonly isStill: boolean;
  readonly onSettled: () => void;
  /** Tells what the reader did in the picture. */
  readonly onAct: (act: Act) => void;
};

/**
 * Where the camera stands at each station: level with the tools, and above the model. `x` and `y`
 * are the middle of what it shows, and `wide` and `tall` how much has to fit in.
 */
const VIEWS = [
  { angle: 0.3, elevation: 0.2, x: 3, y: 28, wide: 124, tall: 92 },
  { angle: 0.14, elevation: 0.16, x: 3, y: 27, wide: 124, tall: 92 },
  { angle: 0.36, elevation: 0.56, x: 1, y: 21, wide: 124, tall: 110 },
] as const;
async function loadPhotos(): Promise<readonly HTMLImageElement[]> {
  return Promise.all(
    SUBJECTS.map(async (type) => {
      const photo = new Image();
      photo.src = `/pictures/barrier-${type}.webp`;
      await photo.decode();
      return photo;
    }),
  );
}

export async function createStepScene(
  canvas: HTMLCanvasElement,
  { onAct, ...options }: Options,
): Promise<StepScene> {
  const photos = await loadPhotos();
  return createLampWalk(canvas, {
    ...options,
    views: VIEWS,
    hasNumbers: true,
    builders: [buildReport, buildVerify, buildPlan].map(
      (build) => (kit) => build({ ...kit, photos, onAct }),
    ),
  });
}
