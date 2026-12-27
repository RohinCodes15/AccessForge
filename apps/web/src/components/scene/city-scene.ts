import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { modelPoint, type CityModel } from "@/lib/city-model";
import { noteMotion } from "@/lib/webgl";
import { buildingMesh, streetMesh, type MeshData } from "./city-mesh";
import { propGeometries } from "./city-props";
import { BARRIERS, BUILDINGS, GROUND, PROPS, STREETS } from "./city-shaders";
import { spreadOut } from "./spread-out";
import { createTrial } from "./trial";

// A demo city's real buildings and streets at blue hour, as a model in brick and trim. The buildings
// rise, their windows come on one by one, the barriers land, and the camera circles slowly. Loaded
// on demand by CityBackdrop.

export type SceneCity = {
  readonly model: CityModel;
  /** Longitude and latitude of each barrier. */
  readonly barriers: readonly (readonly [number, number])[];
};
export type CityScene = {
  readonly resize: () => void;
  readonly setPlaying: (isPlaying: boolean) => void;
  /** Pointer position over the picture: -1 to 1 inside it, and beyond that beside it. */
  readonly lean: (x: number, y: number) => void;
  /** How far the page has scrolled past the city, 0 to 1. The camera flies down into the streets. */
  readonly approach: (share: number) => void;
  /** Makes the city on show give way to another. */
  readonly show: (city: SceneCity) => Promise<void>;
  readonly dispose: () => void;
};

const INTRO_S = 4.2;
const FIRST_LANDING_S = 2.4;
const LANDING_STAGGER_S = 0.17;
const SINK_S = 0.5;
const ORBIT_RAD_PER_S = 0.03;
const START_ANGLE = 0.5;
const LEAN_RAD = { x: 0.14, y: 0.05 } as const;
/** The camera comes down from above the roofs until the towers stand against the sky. */
const ELEVATION = { start: 0.98, end: 0.36 } as const;
const FIELD_OF_VIEW = 26;
const DISTANCE_M = 1150;
/** A town of houses is looked at from closer by than a downtown of towers. */
const CLOSEST = { share: 0.62, roofs: 8, towers: 90 } as const;
/** At the end of the flight down: this much closer, and seen from this much higher. */
const DIVE = { closer: 0.55, higher: 0.5 } as const;
const LOOK_AT_M = 60;
const MAX_BARRIERS = 14;
const BARRIER_GAP_M = 42;
const RING_M = 90;
const BEAM_M = 135;
const MAX_PIXEL_RATIO = 1.5;
/** Where the middle of the city stands in the picture. */
const FOCUS = { x: 0.5, y: 0.62 } as const;
const LONGEST_STEP_MS = 60;

const easeOut = (t: number) => 1 - (1 - t) ** 4;
const share = (time: number, start: number, length: number) =>
  MathUtils.clamp((time - start) / length, 0, 1);

function toGeometry({ position, normal, detail, top, index }: MeshData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  if (normal) geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("detail", new BufferAttribute(detail, 4));
  if (top?.length) geometry.setAttribute("top", new BufferAttribute(top, 1));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** Lets the picture on show move on between two pieces of building work. */
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Everything that differs from city to city, worked out over several frames. */
async function shapeCity(city: SceneCity) {
  const buildings = toGeometry(buildingMesh(city.model));
  await nextFrame();
  const streets = toGeometry(streetMesh(city.model));
  await nextFrame();
  const props = propGeometries(city.model);
  await nextFrame();
  const { radius } = city.model;
  return {
    buildings,
    streets,
    props,
    rings: barrierGeometry(city),
    radius,
    back: standBack(city.model),
  };
}
type CityShapes = Awaited<ReturnType<typeof shapeCity>>;

/** How far back to stand, as a share of `DISTANCE_M`, from how high the higher roofs are. */
function standBack({ buildings }: CityModel): number {
  const heights = buildings.map(([height]) => height!).sort((a, b) => a - b);
  const high = heights[Math.floor(heights.length * 0.9)] ?? 0;
  const { share, roofs, towers } = CLOSEST;
  return MathUtils.lerp(share, 1, MathUtils.smoothstep(high, roofs, towers));
}

function barrierGeometry({ model, barriers }: SceneCity): InstancedBufferGeometry {
  const spots = spreadOut(
    barriers
      .map(([lng, lat]) => modelPoint(model.center, { lng, lat }))
      .filter(([x, z]) => Math.hypot(x, z) < model.radius * 0.7),
    BARRIER_GAP_M,
  ).slice(0, MAX_BARRIERS);
  const geometry = new InstancedBufferGeometry();
  const square = new PlaneGeometry(1, 1);
  geometry.index = square.index;
  geometry.setAttribute("position", square.getAttribute("position"));
  geometry.setAttribute(
    "spot",
    new InstancedBufferAttribute(
      new Float32Array(
        spots.flatMap(([x, z], order) => [
          x,
          z,
          FIRST_LANDING_S + order * LANDING_STAGGER_S,
          order,
        ]),
      ),
      4,
    ),
  );
  geometry.instanceCount = spots.length;
  return geometry;
}

/** Builds the scene on a canvas. `isStill` draws the finished city once, with no movement. */
export async function createCityScene(
  canvas: HTMLCanvasElement,
  first: SceneCity,
  { isStill, onSettled }: { readonly isStill: boolean; readonly onSettled: () => void },
): Promise<CityScene> {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  // Asking every shader for its errors makes the page wait for the graphics chip.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV === "development";
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 40, 6000);
  // One object holds each value, so every material reads the same clock.
  const uniforms = {
    uClock: { value: isStill ? INTRO_S * 2 : 0 },
    uSink: { value: 0 },
    uRadius: { value: first.model.radius },
    uEye: { value: new Vector3() },
    uTorch: { value: new Vector3() },
    uIsStill: { value: isStill ? 1 : 0 },
  };
  const glow = {
    transparent: true,
    premultipliedAlpha: true,
    blending: AdditiveBlending,
    depthWrite: false,
  } as const;
  const shaded = (
    { vertex, fragment }: { readonly vertex: string; readonly fragment: string },
    extra: ConstructorParameters<typeof ShaderMaterial>[0] = {},
  ) =>
    new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      ...extra,
      uniforms: { ...uniforms, ...extra.uniforms },
    });

  const ground = new Mesh(
    new CircleGeometry(first.model.radius, 64).rotateX(-Math.PI / 2).translate(0, -0.5, 0),
    shaded(GROUND),
  );
  const buildings = new Mesh(new BufferGeometry(), shaded(BUILDINGS));
  // The asphalt covers the ground, and the light of its lamps is added on top.
  const streets = new Mesh(
    new BufferGeometry(),
    shaded(STREETS, { transparent: true, premultipliedAlpha: true, depthWrite: false }),
  );
  /** Trees, water towers and vents. */
  const props = [0, 1, 2].map(() => new Mesh(new InstancedBufferGeometry(), shaded(PROPS)));
  const rings = new Mesh(
    new InstancedBufferGeometry(),
    shaded(BARRIERS, { ...glow, uniforms: { uSize: { value: RING_M }, uIsBeam: { value: 0 } } }),
  );
  const beams = new Mesh(
    rings.geometry,
    shaded(BARRIERS, {
      ...glow,
      depthTest: false,
      uniforms: { uSize: { value: BEAM_M }, uIsBeam: { value: 1 } },
    }),
  );
  const parts = [ground, buildings, ...props, streets, rings, beams];
  parts.forEach((part, order) => {
    // Everything stands inside the camera's view, and moves in the shader where three cannot see.
    part.frustumCulled = false;
    part.renderOrder = order;
  });
  scene.add(...parts);

  function put(shapes: CityShapes): void {
    [buildings, ...props, streets, rings].forEach(({ geometry }) => geometry.dispose());
    buildings.geometry = shapes.buildings;
    streets.geometry = shapes.streets;
    shapes.props.forEach((geometry, index) => {
      props[index]!.geometry = geometry;
    });
    rings.geometry = shapes.rings;
    beams.geometry = rings.geometry;
    uniforms.uRadius.value = shapes.radius;
    back.to = shapes.back;
  }
  const back = { to: 1, at: 1 };
  put(await shapeCity(first));
  back.at = back.to;
  await renderer.compileAsync(scene, camera);

  let width = 1;
  let height = 1;
  /** Runs on from city to city, so the camera never jumps when one gives way to another. */
  let orbit = isStill ? INTRO_S : 0;
  let next: CityShapes | null = null;
  let wanted = first;
  let last: number | null = null;
  let frame = 0;
  let isPlaying = false;
  let isGone = false;
  const trial = createTrial();
  const pointer = { x: 0, y: 0, atX: 0, atY: 0, strength: 0, isThere: false };
  const dive = { to: 0, at: 0 };
  const raycaster = new Raycaster();
  const street = new Plane(new Vector3(0, 1, 0), 0);
  const target = new Vector3();

  function aimTorch(): void {
    pointer.strength += ((pointer.isThere ? 1 : 0) - pointer.strength) * 0.05;
    raycaster.setFromCamera(new Vector2(pointer.atX, -pointer.atY), camera);
    if (raycaster.ray.intersectPlane(street, target)) {
      uniforms.uTorch.value.set(target.x, target.z, pointer.strength);
    }
  }

  function draw(): void {
    pointer.atX += (pointer.x - pointer.atX) * 0.07;
    pointer.atY += (pointer.y - pointer.atY) * 0.07;
    const arrived = easeOut(share(orbit, 0, INTRO_S));
    const angle = START_ANGLE - (1 - arrived) * 0.5 + orbit * ORBIT_RAD_PER_S;
    const turn = angle + pointer.atX * LEAN_RAD.x;
    dive.at += (dive.to - dive.at) * 0.14;
    back.at += (back.to - back.at) * (isPlaying ? 0.04 : 1);
    // Seen from closer by, the pins are smaller, so they are the same size in every picture.
    rings.material.uniforms.uSize!.value = RING_M * back.at;
    beams.material.uniforms.uSize!.value = BEAM_M * back.at;
    const elevation =
      MathUtils.lerp(ELEVATION.start, ELEVATION.end, arrived) +
      pointer.atY * LEAN_RAD.y +
      dive.at * DIVE.higher;
    // Far enough back that the city still fills a narrow phone without spilling off it.
    const distance =
      DISTANCE_M *
      back.at *
      Math.max(1, 0.8 / Math.sqrt(width / height)) *
      (1 - dive.at * DIVE.closer);
    camera.position.set(
      Math.sin(turn) * Math.cos(elevation) * distance,
      Math.sin(elevation) * distance,
      Math.cos(turn) * Math.cos(elevation) * distance,
    );
    camera.lookAt(0, LOOK_AT_M * back.at, 0);
    camera.updateMatrixWorld();
    uniforms.uEye.value.copy(camera.position);
    if (!isStill) aimTorch();
    renderer.render(scene, camera);
  }

  function step(seconds: number): void {
    orbit += seconds;
    uniforms.uClock.value += seconds;
    if (!next) return;
    uniforms.uSink.value = Math.min(1, uniforms.uSink.value + seconds / SINK_S);
    if (uniforms.uSink.value < 1) return;
    put(next);
    next = null;
    uniforms.uSink.value = 0;
    uniforms.uClock.value = 0;
  }

  function tick(now: number): void {
    if (!isPlaying) return;
    const elapsed = last === null ? 16 : now - last;
    last = now;
    // Nothing else is built while a city rises. Later it only turns slowly.
    if (uniforms.uClock.value < INTRO_S) noteMotion();
    // A long gap (a background tab, a stalled frame) must not jump the city forward.
    step(Math.min(elapsed, LONGEST_STEP_MS) / 1000);
    draw();
    if (trial.isTooSlow(elapsed)) {
      settle();
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  /** Too slow to animate well here: show the finished city as a picture and stop. */
  function settle(): void {
    isPlaying = false;
    orbit = Math.max(orbit, INTRO_S);
    uniforms.uClock.value = INTRO_S * 2;
    draw();
    onSettled();
  }

  // The first frame is about to come.
  if (!isStill) noteMotion();
  return {
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
      renderer.setDrawingBufferSize(width, height, ratio);
      camera.aspect = width / height;
      camera.setViewOffset(
        width,
        height,
        (0.5 - FOCUS.x) * width,
        (0.5 - FOCUS.y) * height,
        width,
        height,
      );
      camera.updateProjectionMatrix();
      draw();
    },
    setPlaying(willPlay) {
      if (isStill || willPlay === isPlaying) return;
      isPlaying = willPlay;
      last = null;
      trial.reset();
      cancelAnimationFrame(frame);
      if (willPlay) frame = requestAnimationFrame(tick);
    },
    lean(x, y) {
      pointer.x = MathUtils.clamp(x, -1.5, 1.5);
      pointer.y = MathUtils.clamp(y, -1.5, 1.5);
      pointer.isThere = true;
    },
    approach(share) {
      dive.to = MathUtils.clamp(share, 0, 1);
    },
    async show(city) {
      wanted = city;
      const shapes = await shapeCity(city);
      // Another city may have been asked for in the meantime, or the page left.
      if (wanted !== city || isGone) return;
      if (isPlaying) {
        next = shapes;
        return;
      }
      put(shapes);
      draw();
    },
    dispose() {
      isGone = true;
      isPlaying = false;
      cancelAnimationFrame(frame);
      parts.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
