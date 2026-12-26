import {
  ACESFilmicToneMapping,
  Color,
  CubeUVReflectionMapping,
  DataTexture,
  DirectionalLight,
  Fog,
  HalfFloatType,
  HemisphereLight,
  InstancedMesh,
  LinearFilter,
  Material,
  MathUtils,
  Mesh,
  PCFShadowMap,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  ShaderChunk,
  Texture,
  WebGLRenderer,
  type BufferGeometry,
  type Camera,
  type CanvasTexture,
  type Object3D,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { whenStill } from "@/lib/webgl";
import { drawnTexture } from "./street-kit";

// What every 3D street shares: the renderer, the evening light, and putting it all away again.

const MAX_PIXEL_RATIO = 1.5;
const NIGHT = STAGE_COLORS.canvas;
const MOONLIGHT = new Color("#a9cfff");

// A lamp that is off or out of reach adds nothing to a pixel, but three.js works out its light for
// every one of them. Skipping those keeps the page smooth on a battery, with the same picture.
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replaceAll(
  "RE_Direct( directLight",
  "if ( directLight.visible ) RE_Direct( directLight",
);

export type Stage = {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  /** Gets all that is visible ready to be drawn, also what is not in the picture yet. */
  readonly prepare: (camera: Camera) => Promise<void>;
  /** Evening is 0 and night is 1. */
  readonly fall: (night: number) => void;
  readonly resize: (width: number, height: number) => void;
  /** For slow computers: no shadows, and one pixel for each pixel of the page. */
  readonly simplify: (width: number, height: number) => void;
  readonly dispose: () => void;
};

type Middle = { readonly x: number; readonly z: number };

/** An empty street at dusk, with its light aimed at `middle`. */
export function createStage(canvas: HTMLCanvasElement, middle: Middle): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  // Asking every shader for its errors makes the page wait for the graphics chip.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV === "development";
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  scene.fog = new Fog(new Color(NIGHT), 1000, 1900);
  const surroundings = roomLight(renderer);
  scene.environment = surroundings;
  const { moon, fall } = lightStreet(scene, middle);
  return {
    renderer,
    scene,
    fall,
    async prepare(camera) {
      await renderer.compileAsync(scene, camera);
      await breathe();
      await inPieces([...readyMaterials(renderer), ...readyShapes(scene)]);
      await breathe();
      // Whatever is drawn for the first time holds up its frame, so all of it is drawn once, unseen.
      const culled: Object3D[] = [];
      scene.traverse((part) => part.frustumCulled && culled.push(part));
      culled.forEach((part) => (part.frustumCulled = false));
      renderer.render(scene, camera);
      culled.forEach((part) => (part.frustumCulled = true));
    },
    resize(width, height) {
      const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
      renderer.setDrawingBufferSize(width, height, ratio);
    },
    simplify(width, height) {
      // The moon keeps its shadow map: a light without one needs new shaders for everything, and
      // building those holds a slow computer up for seconds.
      renderer.shadowMap.autoUpdate = false;
      scene.traverse((part) => (part.receiveShadow = false));
      renderer.setDrawingBufferSize(width, height, 1);
    },
    dispose() {
      scene.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        (part.geometry as BufferGeometry).dispose();
        if (part instanceof InstancedMesh) part.dispose();
        for (const material of [part.material].flat() as Material[]) {
          Object.values(material).forEach((value) => value instanceof Texture && value.dispose());
          material.dispose();
        }
      });
      surroundings.dispose();
      moon.dispose();
      renderer.dispose();
      // Browsers allow only a few contexts at once, and a map may be waiting for this one.
      renderer.forceContextLoss();
    },
  };
}

/** What the first use of each shader would otherwise look up in the middle of a frame. */
const readyMaterials = (renderer: WebGLRenderer) =>
  (renderer.info.programs ?? []).map((program) => () => void program.getUniforms());

/** The size of each shape, which decides whether it is in the picture. */
const readyShapes = (scene: Scene) => {
  const shapes = new Set<BufferGeometry>();
  scene.traverse((part) => part instanceof Mesh && shapes.add(part.geometry as BufferGeometry));
  return [...shapes].map((shape) => () => shape.boundingSphere ?? shape.computeBoundingSphere());
};

/** How long building work may take in one frame. */
const PIECE_MS = 8;

/** Does many small jobs, with a frame drawn in between whenever they have taken long enough. */
async function inPieces(jobs: readonly (() => void)[]): Promise<void> {
  let since = performance.now();
  for (const job of jobs) {
    job();
    if (performance.now() - since < PIECE_MS) continue;
    await breathe();
    since = performance.now();
  }
}

let room: { data: Uint16Array; width: number; height: number } | undefined;

/** The soft light of a room, which every street reflects. Worked out once, as it takes a while. */
function roomLight(renderer: WebGLRenderer): Texture {
  if (!room) {
    const pmrem = new PMREMGenerator(renderer);
    const model = new RoomEnvironment();
    // Nothing on these streets is polished enough to need a sharper picture of it.
    const target = pmrem.fromScene(model, 0.04, 0.1, 100, { size: 64 });
    const { width, height } = target;
    const data = new Uint16Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, data);
    model.dispose();
    pmrem.dispose();
    // A browser need not hand such numbers back. Then every street works out its own light.
    if (!data.some(Boolean)) return target.texture;
    target.dispose();
    room = { data, width, height };
  }
  const { data, width, height } = room;
  const light = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  light.mapping = CubeUVReflectionMapping;
  light.magFilter = LinearFilter;
  light.minFilter = LinearFilter;
  light.needsUpdate = true;
  return light;
}

function lightStreet(scene: Scene, middle: Middle) {
  const sky = new HemisphereLight("#9cc7dc", "#2b3a3c", 1);
  scene.add(sky);
  const moon = new DirectionalLight("#dcebff", 2.3);
  moon.position.set(middle.x + 270, 560, middle.z + 450);
  moon.target.position.set(middle.x, 0, middle.z);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, {
    left: -420,
    right: 420,
    top: 360,
    bottom: -320,
    near: 100,
    far: 1500,
  });
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.6;
  // The last of the sunset, along the street.
  const dusk = new DirectionalLight("#ff9d6e", 1.5);
  dusk.position.set(700, 160, 60);
  scene.add(moon, moon.target, dusk);
  return {
    moon,
    fall(night: number) {
      sky.intensity = MathUtils.lerp(0.85, 0.42, night);
      moon.intensity = MathUtils.lerp(2.1, 0.95, night);
      dusk.intensity = MathUtils.lerp(1.6, 0.35, night);
      moon.color.set("#ffe9d2").lerp(MOONLIGHT, night);
      scene.environmentIntensity = MathUtils.lerp(0.28, 0.16, night);
    },
  };
}

/** A round glow that fades to nothing, for pools of light. */
export function softSpot(): CanvasTexture {
  return drawnTexture(128, 128, (pen) => {
    const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, "rgb(255 255 255 / 1)");
    fade.addColorStop(0.35, "rgb(255 255 255 / 0.42)");
    fade.addColorStop(1, "rgb(255 255 255 / 0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 128, 128);
  });
}

/** Lets the page answer between two pieces of building work, and waits while it is scrolled. */
export const breathe = () => new Promise<void>(whenStill);
