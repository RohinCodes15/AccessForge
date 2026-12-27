import {
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Texture,
} from "three";
import { expect, it, vi } from "vitest";
import { createStage } from "./stage";

vi.mock("three", async (original) => ({
  ...(await original<typeof import("three")>()),
  WebGLRenderer: class {
    readonly debug = {};
    readonly shadowMap = { autoUpdate: true };
    readonly setDrawingBufferSize = vi.fn();
    readonly readRenderTargetPixels = vi.fn();
    readonly setRenderTarget = vi.fn();
    readonly compile = vi.fn();
    readonly compileAsync = vi.fn(async () => {});
    readonly info = { programs: [] };
    readonly render = vi.fn();
  },
  PMREMGenerator: class {
    readonly fromScene = () => ({ width: 1, height: 1, texture: new Texture() });
    readonly dispose = vi.fn();
  },
}));

it("goes without shadows on a slow computer, but keeps the shaders it has", async () => {
  const { scene, renderer, simplify } = await createStage(document.createElement("canvas"), {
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

it("draws everything once before it is shown, a few materials at a time, and leaves it as it was", async () => {
  const { scene, renderer, prepare } = await createStage(document.createElement("canvas"), {
    x: 0,
    z: 0,
  });
  const paints = Array.from({ length: 6 }, () => new MeshStandardMaterial());
  const parts = [...paints, paints[0]!].map((paint) => new Mesh(new BoxGeometry(), paint));
  parts[2]!.frustumCulled = false;
  scene.add(...parts);
  const drawn: number[][] = [];
  const camera = new PerspectiveCamera();
  vi.mocked(renderer.render).mockImplementation(() => {
    drawn.push(parts.flatMap(({ layers }, index) => (layers.test(camera.layers) ? [index] : [])));
  });

  await prepare(camera);

  expect(drawn).toEqual([[0, 1, 2, 3, 4, 6], [5]]);
  expect(parts.every(({ layers }) => layers.test(camera.layers))).toBe(true);
  expect(parts.map(({ frustumCulled }) => frustumCulled)).toEqual(
    parts.map((_, index) => index !== 2),
  );
});
