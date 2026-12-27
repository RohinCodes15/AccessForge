import { BoxGeometry, DirectionalLight, Mesh, MeshStandardMaterial, Texture } from "three";
import { expect, it, vi } from "vitest";
import { createStage } from "./stage";

vi.mock("three", async (original) => ({
  ...(await original<typeof import("three")>()),
  WebGLRenderer: class {
    readonly debug = {};
    readonly shadowMap = { autoUpdate: true };
    readonly setDrawingBufferSize = vi.fn();
    readonly readRenderTargetPixels = vi.fn();
  },
  PMREMGenerator: class {
    readonly fromScene = () => ({ width: 1, height: 1, texture: new Texture() });
    readonly dispose = vi.fn();
  },
}));

it("goes without shadows on a slow computer, but keeps the shaders it has", () => {
  const { scene, renderer, simplify } = createStage(document.createElement("canvas"), {
    x: 0,
    z: 0,
  });
  const house = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  house.receiveShadow = true;
  scene.add(house);

  simplify(300, 200);

  expect(house.receiveShadow).toBe(false);
  expect(renderer.shadowMap.autoUpdate).toBe(false);
  expect(renderer.setDrawingBufferSize).toHaveBeenCalledWith(300, 200, 1);
  // A light that stops casting a shadow makes three.js build every shader again.
  expect(
    scene.children.filter((part) => part instanceof DirectionalLight && part.castShadow),
  ).toHaveLength(1);
});
