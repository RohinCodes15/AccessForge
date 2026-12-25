import { OrthographicCamera } from "three";
import { project } from "@/components/home/iso";

export type Frame = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};
const AWAY = 900;

/**
 * Looks at the ground just as `project` draws it, so whatever a page lays over the picture by
 * those numbers stands where it should. `size` is how large the models are for one unit of the
 * drawing, and `place` finds a point of the drawing's ground among them.
 */
export function planCamera(
  { top, width, height }: Frame,
  size = 1,
  place: (at: number) => readonly [x: number, z: number] = (at) => [at, at],
): OrthographicCamera {
  const [across, down] = project(1000, 0);
  const elevation = Math.asin(down / across);
  const unit = (size * Math.SQRT1_2 * 1000) / across;
  const [halfWidth, halfHeight] = [(width / 2) * unit, (height / 2) * unit];
  const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 1, 3000);
  const [x, z] = place(((top + height / 2) * 1000) / down / 2);
  const flat = AWAY * Math.cos(elevation) * Math.SQRT1_2;
  camera.position.set(x + flat, AWAY * Math.sin(elevation), z + flat);
  camera.lookAt(x, 0, z);
  return camera;
}
