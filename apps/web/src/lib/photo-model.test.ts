// @vitest-environment node
import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-web/wasm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { INPUT_EDGE, suggestFromPixels } from "./photo-model";
import heads from "./photo-model-heads.json";

// The first features Python's onnxruntime gives for the gradient below.
const PYTHON_FEATURES = [
  -0.08500000089406967, -0.03099999949336052, 0.012000000104308128, 0.009999999776482582,
  0.12600000202655792, 0.02500000037252903,
];

const gradient = Uint8ClampedArray.from({ length: INPUT_EDGE * INPUT_EDGE * 4 }, (_, index) => {
  const x = Math.floor(index / 4) % INPUT_EDGE;
  const y = Math.floor(index / 4 / INPUT_EDGE);
  return [x, y, Math.floor((x + y) / 2), 255][index % 4];
});

/** A stand-in model whose features point straight along one class of the type layer. */
function modelSeeing(type: string, strength: number): ort.InferenceSession {
  const row = heads.type.weights[heads.type.classes.indexOf(type)];
  const data = Float32Array.from(row, (weight) => weight * strength);
  return { run: async () => ({ features: { data } }) } as unknown as ort.InferenceSession;
}

describe("photo model", () => {
  let model: ort.InferenceSession;
  beforeAll(async () => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = readFileSync(
      "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
    );
    model = await ort.InferenceSession.create(
      readFileSync("public/models/tinyclip-vision-q8.onnx"),
    );
  }, 30_000);

  it("reads pixels the way the model was trained, matching Python", async () => {
    const run = vi.spyOn(model, "run");

    await suggestFromPixels(gradient, model);

    const { features } = await run.mock.results[0].value;
    PYTHON_FEATURES.forEach((value, index) => expect(features.data[index]).toBeCloseTo(value, 1.5));
  });

  it("suggests a barrier type and a severity on our scale when it is sure", async () => {
    const guess = await suggestFromPixels(gradient, modelSeeing("obstruction", 1));

    expect(guess?.type).toBe("obstruction");
    expect(guess?.confidence).toBeGreaterThan(heads.minConfidence);
    expect([2, 3, 4]).toContain(guess?.severity);
  });

  it("suggests nothing when it sees no barrier or is unsure", async () => {
    expect(await suggestFromPixels(gradient, modelSeeing("none", 1))).toBeNull();
    expect(await suggestFromPixels(gradient, modelSeeing("obstruction", 0))).toBeNull();
  });
});
