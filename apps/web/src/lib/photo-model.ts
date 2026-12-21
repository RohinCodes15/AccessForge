import * as ort from "onnxruntime-web/wasm";
import { BARRIER_TYPES, type BarrierType, type Severity } from "./barriers";
// Trained on Project Sidewalk labels; how, and how well it does: public/models/README.md.
import heads from "./photo-model-heads.json";

/** A modeled guess from one photo. `confidence` is the type's share, not a chance of being right. */
export type PhotoSuggestion = {
  readonly type: BarrierType;
  readonly severity: Severity;
  readonly confidence: number;
};

type Head = {
  readonly weights: readonly (readonly number[])[];
  readonly bias: readonly number[];
};

export const MODEL_URL = "/models/tinyclip-vision-q8.onnx";
export const INPUT_EDGE = 224;
const CHANNELS = 3;
const RGBA = 4;
const MAX_BYTE = 255;
// CLIP's own input normalization.
const MEAN = [0.48145466, 0.4578275, 0.40821073];
const DEVIATION = [0.26862954, 0.26130258, 0.27577711];

let session: Promise<ort.InferenceSession> | null = null;

function loadSession(): Promise<ort.InferenceSession> {
  // One thread: more would need cross-origin isolation, which the map tiles do not allow.
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {
    wasm: new URL("onnxruntime-web/ort-wasm-simd-threaded.wasm", import.meta.url).href,
  };
  session ??= ort.InferenceSession.create(MODEL_URL).catch((error: unknown) => {
    session = null; // A failed download can be tried again.
    throw error;
  });
  return session;
}

/** Channel-first, normalized copy of square RGBA pixels, as the model expects. */
function toInput(rgba: Uint8ClampedArray): ort.Tensor {
  const pixels = INPUT_EDGE * INPUT_EDGE;
  const input = Float32Array.from({ length: CHANNELS * pixels }, (_, index) => {
    const channel = Math.floor(index / pixels);
    const value = rgba[(index % pixels) * RGBA + channel] / MAX_BYTE;
    return (value - MEAN[channel]) / DEVIATION[channel];
  });
  return new ort.Tensor("float32", input, [1, CHANNELS, INPUT_EDGE, INPUT_EDGE]);
}

function shares({ weights, bias }: Head, features: Float32Array): readonly number[] {
  const scores = weights.map((row, index) =>
    row.reduce((sum, weight, at) => sum + weight * features[at], bias[index]),
  );
  const highest = Math.max(...scores);
  const powers = scores.map((score) => Math.exp(score - highest));
  const total = powers.reduce((sum, power) => sum + power, 0);
  return powers.map((power) => power / total);
}

const indexOfMax = (values: readonly number[]) => values.indexOf(Math.max(...values));

/** The model's guess for a square of pixels, or null when it sees no barrier or is unsure. */
export async function suggestFromPixels(
  rgba: Uint8ClampedArray,
  model: ort.InferenceSession,
): Promise<PhotoSuggestion | null> {
  const { features } = await model.run({ pixels: toInput(rgba) });
  const vector = features.data as Float32Array;
  const typeShares = shares(heads.type, vector);
  const best = indexOfMax(typeShares);
  const type = BARRIER_TYPES.find((item) => item === heads.type.classes[best]);
  if (!type || typeShares[best] < heads.minConfidence) return null;
  const severity = heads.severity.classes[indexOfMax(shares(heads.severity, vector))] as Severity;
  return { type, severity, confidence: typeShares[best] };
}

/** Looks at the middle square of a photo. Everything runs on this device. */
export async function suggestFromPhoto(photo: Blob): Promise<PhotoSuggestion | null> {
  const image = await createImageBitmap(photo);
  const edge = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = INPUT_EDGE;
  canvas.height = INPUT_EDGE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser cannot read photos.");
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    (image.width - edge) / 2,
    (image.height - edge) / 2,
    edge,
    edge,
    0,
    0,
    INPUT_EDGE,
    INPUT_EDGE,
  );
  image.close();
  const { data } = context.getImageData(0, 0, INPUT_EDGE, INPUT_EDGE);
  return suggestFromPixels(data, await loadSession());
}
