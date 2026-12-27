import { Box3, Group, PerspectiveCamera, Vector3, type CanvasTexture, type Object3D } from "three";
import { createStage, softSpot } from "@/components/scene/stage";
import { createFinishes, type Finishes } from "@/components/scene/street-kit";

// Photographs models of the 3D streets on a clear background.

export type Set = { readonly finishes: Finishes; readonly spot: CanvasTexture };
type Aim = {
  readonly fieldOfView: number;
  readonly from: readonly [number, number, number];
  readonly at: readonly [number, number, number];
};
/** Looks from this direction and steps back until everything fits. */
type Fit = { readonly angle: number; readonly elevation: number; readonly margin?: number };
export type Shoot = {
  readonly width: number;
  readonly height: number;
  readonly view: Aim | Fit;
  /** 0 is evening, 1 is night. */
  readonly night?: number;
  /** What the camera fits to, when that is not everything. */
  readonly build: (set: Set) => { readonly all: Object3D; readonly fit?: Object3D };
};

const NARROW = 18;

function fit(
  camera: PerspectiveCamera,
  subject: Object3D,
  { angle, elevation, margin = 0.04 }: Fit,
) {
  const bounds = new Box3().setFromObject(subject);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (index) =>
      new Vector3(
        index & 1 ? bounds.max.x : bounds.min.x,
        index & 2 ? bounds.max.y : bounds.min.y,
        index & 4 ? bounds.max.z : bounds.min.z,
      ),
  );
  const middle = bounds.getCenter(new Vector3());
  let distance = bounds.getSize(new Vector3()).length() * 4;
  for (let round = 0; round < 12; round += 1) {
    camera.position.set(
      middle.x + Math.sin(angle) * Math.cos(elevation) * distance,
      middle.y + Math.sin(elevation) * distance,
      middle.z + Math.cos(angle) * Math.cos(elevation) * distance,
    );
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    const seen = corners.map((corner) => corner.clone().project(camera));
    const [xs, ys] = [seen.map(({ x }) => x), seen.map(({ y }) => y)];
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [low, high] = [Math.min(...ys), Math.max(...ys)];
    distance *= Math.max(right - left, high - low) / 2 / (1 - margin * 2);
    const tall = Math.tan((camera.fov * Math.PI) / 360) * distance;
    middle.add(
      new Vector3((left + right) / 2, 0, 0)
        .setY((low + high) / 2 / camera.aspect)
        .multiplyScalar(tall * camera.aspect)
        .applyQuaternion(camera.quaternion),
    );
  }
}

/** One picture, as a canvas. */
export async function shoot({
  width,
  height,
  view,
  night = 0.45,
  build,
}: Shoot): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  const stage = await createStage(canvas, { x: 0, z: 0 });
  const finishes = createFinishes();
  const { all, fit: subject = all } = build({ finishes, spot: softSpot() });
  stage.scene.add(all);
  stage.fall(night);
  // Closer shadows than on a whole street, so small things have crisp ones.
  stage.scene.traverse((part) => {
    if (!("shadow" in part) || !("castShadow" in part) || !part.castShadow) return;
    const { camera } = part.shadow as { camera: PerspectiveCamera };
    Object.assign(camera, { left: -240, right: 240, top: 220, bottom: -220 });
  });
  stage.renderer.setPixelRatio(1);
  stage.renderer.setSize(width, height, false);
  const isAimed = "from" in view;
  const camera = new PerspectiveCamera(
    isAimed ? view.fieldOfView : NARROW,
    width / height,
    5,
    4000,
  );
  if (isAimed) {
    camera.position.set(...view.from);
    camera.lookAt(...view.at);
  } else fit(camera, subject, view);
  stage.renderer.render(stage.scene, camera);
  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  picture.getContext("2d")!.drawImage(canvas, 0, 0);
  stage.dispose();
  return picture;
}

export const together = (...parts: readonly Object3D[]): Group => {
  const group = new Group();
  parts.forEach((part) => group.add(part));
  return group;
};
/** Moves, turns and sizes a model, and hands it back. */
export function put<T extends Object3D>(
  model: T,
  [x, y, z]: readonly [number, number, number],
  { turn = 0, size = 1 }: { readonly turn?: number; readonly size?: number } = {},
): T {
  model.position.set(x, y, z);
  model.rotation.y = turn;
  model.scale.setScalar(size);
  return model;
}
