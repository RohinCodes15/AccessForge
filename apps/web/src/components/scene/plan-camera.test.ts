import { Vector3 } from "three";
import { expect, it } from "vitest";
import { project } from "@/components/home/iso";
import { planCamera } from "./plan-camera";

const FRAME = { left: -182, top: -138, width: 364, height: 252 };

it.each([
  [0, 0, 0],
  [80, -60, 0],
  [-90, 40, 30],
])("sees the point %d, %d, %d where the drawing has it", (x, y, up) => {
  const camera = planCamera(FRAME);
  camera.updateMatrixWorld();
  const seen = new Vector3(x, up, y).project(camera);

  const [across, down] = project(x, y, up);
  expect(((seen.x + 1) / 2) * FRAME.width + FRAME.left).toBeCloseTo(across, 0);
  // The drawing shows heights a little shorter than they are: under two units at a roof.
  const drawn = ((1 - seen.y) / 2) * FRAME.height + FRAME.top;
  expect(Math.abs(drawn - down)).toBeLessThan(up ? 2 : 0.5);
});
