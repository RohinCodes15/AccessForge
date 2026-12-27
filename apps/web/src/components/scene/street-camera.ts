import { MathUtils, PerspectiveCamera } from "three";
import { STAGE_COUNT } from "@/components/home/block-story";

// Where the reader stands: the camera moves in on whatever each passage talks about, and a drag
// swings it round the corner until the story moves on.

export type Shot = {
  readonly x: number;
  readonly z: number;
  /** How much of the street, top to bottom, is in the picture. */
  readonly tall: number;
  readonly angle: number;
  readonly elevation: number;
};
/** One for each passage, then the view the story ends on. */
const SHOTS: readonly Shot[] = [
  { x: 254, z: 210, tall: 425, angle: 0.785, elevation: 0.56 },
  { x: 200, z: 280, tall: 260, angle: 0.95, elevation: 0.6 },
  { x: 268, z: 196, tall: 350, angle: 0.78, elevation: 0.66 },
  { x: 268, z: 200, tall: 290, angle: 0.66, elevation: 0.6 },
  { x: 300, z: 184, tall: 360, angle: 0.7, elevation: 0.54 },
  { x: 256, z: 190, tall: 440, angle: 0.785, elevation: 0.5 },
];
const FIELD_OF_VIEW = 24;
/** Narrower than this and the camera steps back, so the whole width still fits. */
const FULL_ASPECT = 1.45;
/** Buildings have windows on the two walls that face this way, so nobody may walk round the back. */
const SWING = { angle: 0.62, down: 0.26, up: 0.5 } as const;
/** The share of each passage in which the camera holds still. */
const HOLD = 0.45;

export type StreetCamera = {
  readonly camera: PerspectiveCamera;
  readonly resize: (width: number, height: number) => void;
  /** Swings the view by this many radians. */
  readonly swing: (angle: number, elevation: number) => void;
  /** Lets the view ease back to where the story wants it. */
  readonly release: () => void;
  readonly update: (progress: number, seconds: number) => void;
};

function shotAt(progress: number): Shot {
  const place = MathUtils.clamp(progress * STAGE_COUNT - 0.5, 0, STAGE_COUNT - 1);
  const index = Math.min(Math.floor(place), STAGE_COUNT - 2);
  const [from, to] = [SHOTS[index]!, SHOTS[index + 1]!];
  const share = MathUtils.smootherstep(place - index, HOLD / 2, 1 - HOLD / 2);
  const mix = (key: keyof Shot) => MathUtils.lerp(from[key], to[key], share);
  return {
    x: mix("x"),
    z: mix("z"),
    tall: mix("tall"),
    angle: mix("angle"),
    elevation: mix("elevation"),
  };
}

/** How much further back the camera starts when it stays on one view, and how fast it moves in. */
const APPROACH = { from: 0.42, rate: 0.95 } as const;

/** Follows the story's passages, or moves in on one `fixed` view and stays there. */
export function createStreetCamera(fixed?: Shot): StreetCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 50, 5000);
  const wanted = { angle: 0, elevation: 0 };
  const now = { angle: 0, elevation: 0 };
  let isReleased = false;
  let approach = fixed ? APPROACH.from : 0;
  return {
    camera,
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    swing(angle, elevation) {
      isReleased = false;
      wanted.angle = MathUtils.clamp(wanted.angle + angle, -SWING.angle, SWING.angle);
      wanted.elevation = MathUtils.clamp(wanted.elevation + elevation, -SWING.down, SWING.up);
    },
    release() {
      isReleased = true;
    },
    update(progress, seconds) {
      if (isReleased) {
        const fade = Math.exp(-seconds * 2.4);
        wanted.angle *= fade;
        wanted.elevation *= fade;
      }
      const follow = 1 - Math.exp(-seconds * 9);
      now.angle += (wanted.angle - now.angle) * follow;
      now.elevation += (wanted.elevation - now.elevation) * follow;
      approach *= Math.exp(-seconds * APPROACH.rate);
      const shot = fixed ?? shotAt(progress);
      const angle = shot.angle + now.angle;
      const elevation = shot.elevation + now.elevation;
      const distance =
        ((shot.tall * (1 + approach)) / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2))) *
        Math.max(1, FULL_ASPECT / camera.aspect);
      camera.position.set(
        shot.x + Math.sin(angle) * Math.cos(elevation) * distance,
        Math.sin(elevation) * distance + 20,
        shot.z + Math.cos(angle) * Math.cos(elevation) * distance,
      );
      camera.lookAt(shot.x, 20, shot.z);
      camera.updateMatrixWorld();
    },
  };
}
