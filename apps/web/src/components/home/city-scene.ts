import {
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { BLOCK_SIZE, cityLayout } from "./city-layout";

// The hero's model city: white massing blocks on concrete slabs, standing on the page's yellow.
// Loaded on demand by CityBackdrop. Everything is light in colour, so the ink headline stays
// readable wherever the city passes behind it.

export type CityScene = {
  readonly resize: () => void;
  readonly setPlaying: (isPlaying: boolean) => void;
  /** Pointer position over the hero, each from -1 to 1. */
  readonly lean: (x: number, y: number) => void;
  readonly dispose: () => void;
};

const SEED = 7;
const COLORS = {
  building: "#ffffff",
  block: "#e3e6df",
  barrier: "#d42f10",
  ink: "#1f2329",
} as const;
const RISE_S = 1.1;
const DROP_S = 0.7;
const DROP_START_S = 1.9;
const DROP_STAGGER_S = 0.16;
const DROP_HEIGHT = 9;
const PULSE_S = 2.2;
const PULSE_SCALE = 3.4;
const INTRO_S = 3.8;
const ORBIT_RAD_PER_S = 0.045;
const START_ANGLE = 0.72;
const LEAN_RAD = { x: 0.16, y: 0.07 } as const;
const ELEVATION = 0.62;
const FIELD_OF_VIEW = 26;
const DISTANCE = 76;
const MAX_PIXEL_RATIO = 1.75;
const PHONE_WIDTH = 640;
/** Slower than this on average and the scene settles into a still picture. */
const SLOW_FRAME_MS = 45;
const FRAMES_TO_JUDGE = 40;
// Tall enough to stand above the buildings around it.
const PIN = { radius: 1.15, height: 5.4 } as const;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Rises a little past its height, then settles. */
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const share = (time: number, start: number, length: number) =>
  MathUtils.clamp((time - start) / length, 0, 1);

function bounce(t: number): number {
  if (t < 0.55) return (t / 0.55) ** 2;
  const rest = (t - 0.55) / 0.45;
  return 1 - 0.16 * Math.sin(rest * Math.PI) * (1 - rest);
}

function createPin(): {
  readonly pin: Group;
  readonly ring: Mesh;
  readonly halo: MeshBasicMaterial;
} {
  const red = new MeshLambertMaterial({ color: COLORS.barrier, emissive: COLORS.barrier });
  red.emissiveIntensity = 0.35;
  const tip = new Mesh(new ConeGeometry(PIN.radius * 0.8, PIN.height, 20), red);
  tip.rotation.x = Math.PI;
  tip.position.y = PIN.height / 2;
  const head = new Mesh(new SphereGeometry(PIN.radius, 24, 16), red);
  head.position.y = PIN.height;
  const pin = new Group();
  pin.add(tip, head);
  pin.traverse((part) => {
    part.castShadow = true;
  });
  const halo = new MeshBasicMaterial({
    color: COLORS.barrier,
    transparent: true,
    depthWrite: false,
  });
  const ring = new Mesh(new RingGeometry(0.62, 0.95, 48), halo);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  return { pin, ring, halo };
}

/** Builds the scene on a canvas. `isStill` draws the finished city once, with no movement. */
export function createCityScene(
  canvas: HTMLCanvasElement,
  { isStill, onSettled }: { readonly isStill: boolean; readonly onSettled: () => void },
): CityScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 200);
  const { blocks, buildings, barriers } = cityLayout(SEED);

  scene.add(new HemisphereLight("#ffffff", "#e8c65a", 2.1));
  const sun = new DirectionalLight("#fffaf0", 2.2);
  sun.position.set(-18, 30, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 90 });
  scene.add(sun);

  const ground = new Mesh(new PlaneGeometry(140, 140), new ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const slabs = new InstancedMesh(
    new BoxGeometry(BLOCK_SIZE, 0.16, BLOCK_SIZE),
    new MeshLambertMaterial({ color: COLORS.block }),
    blocks.length,
  );
  blocks.forEach(({ x, z }, index) =>
    slabs.setMatrixAt(index, new Matrix4().makeTranslation(x, 0.08, z)),
  );
  slabs.receiveShadow = true;
  // A unit box standing on the ground, so scaling its height makes it rise.
  const towers = new InstancedMesh(
    new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new MeshLambertMaterial({ color: COLORS.building }),
    buildings.length,
  );
  towers.castShadow = true;
  towers.receiveShadow = true;
  const warm = new Color("#f4f1e4");
  buildings.forEach((_, index) =>
    towers.setColorAt(index, index % 5 === 0 ? warm : new Color(COLORS.building)),
  );
  scene.add(ground, slabs, towers);

  const pins = barriers.map(({ x, z }) => {
    const parts = createPin();
    parts.pin.position.set(x, 0, z);
    const dot = new Mesh(new CircleGeometry(0.5, 28), new MeshBasicMaterial({ color: COLORS.ink }));
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(x, 0.04, z);
    parts.ring.position.setX(x).setZ(z);
    scene.add(parts.pin, parts.ring, dot);
    return { ...parts, dot };
  });

  const matrix = new Matrix4();
  const place = new Vector3();
  const size = new Vector3();
  const upright = new Quaternion();
  function pose(time: number): void {
    if (time <= INTRO_S || isStill) {
      buildings.forEach(({ x, z, width, depth, height, delay }, index) => {
        const rise = Math.max(0.001, easeOutBack(share(time, delay, RISE_S)));
        matrix.compose(place.set(x, 0.16, z), upright, size.set(width, height * rise, depth));
        towers.setMatrixAt(index, matrix);
      });
      towers.instanceMatrix.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }
    pins.forEach(({ pin, ring, halo, dot }, index) => {
      const start = DROP_START_S + index * DROP_STAGGER_S;
      const fall = share(time, start, DROP_S);
      pin.visible = fall > 0;
      dot.visible = fall > 0.5;
      pin.position.y = DROP_HEIGHT * (1 - bounce(fall));
      const beat = Math.max(0, time - start - DROP_S * 0.55) / PULSE_S;
      const wave = isStill ? 0.35 : beat % 1;
      ring.visible = fall > 0.5;
      ring.scale.setScalar(1 + easeOut(wave) * (PULSE_SCALE - 1));
      halo.opacity = (1 - wave) * 0.85;
    });
  }

  let width = 1;
  let height = 1;
  let clock = isStill ? INTRO_S + 1 : 0;
  let last: number | null = null;
  let frame = 0;
  let isPlaying = false;
  let slowness = 0;
  let judged = 0;
  const pointer = { x: 0, y: 0, atX: 0, atY: 0 };

  function draw(): void {
    pose(clock);
    pointer.atX += (pointer.x - pointer.atX) * 0.06;
    pointer.atY += (pointer.y - pointer.atY) * 0.06;
    const angle = START_ANGLE + clock * ORBIT_RAD_PER_S + pointer.atX * LEAN_RAD.x;
    const elevation = ELEVATION + pointer.atY * LEAN_RAD.y;
    // Far enough back that the whole city fits across a narrow phone.
    const distance = DISTANCE * Math.max(1, 0.86 / Math.sqrt(width / height));
    const pull = 1 + 0.35 * (1 - easeOut(share(clock, 0, INTRO_S)));
    camera.position.set(
      Math.sin(angle) * Math.cos(elevation) * distance * pull,
      Math.sin(elevation) * distance * pull,
      Math.cos(angle) * Math.cos(elevation) * distance * pull,
    );
    camera.lookAt(0, 1.5, 0);
    renderer.render(scene, camera);
  }

  function tick(now: number): void {
    if (!isPlaying) return;
    const elapsed = last === null ? 16 : now - last;
    last = now;
    // A long gap (a background tab, a stalled frame) must not jump the city forward.
    clock += Math.min(elapsed, 60) / 1000;
    draw();
    judged += 1;
    slowness += elapsed;
    if (judged === FRAMES_TO_JUDGE) {
      if (slowness / judged > SLOW_FRAME_MS) {
        settle();
        return;
      }
      judged = 0;
      slowness = 0;
    }
    frame = requestAnimationFrame(tick);
  }

  /** Too slow to animate well here: show the finished city as a picture and stop. */
  function settle(): void {
    isPlaying = false;
    clock = Math.max(clock, INTRO_S);
    draw();
    onSettled();
  }

  renderer.shadowMap.autoUpdate = false;
  return {
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      const isPhone = width < PHONE_WIDTH;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, isPhone ? 1.5 : MAX_PIXEL_RATIO));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // The city stands to the right of the headline, or under it on a phone.
      const focus = isPhone ? { x: 0.6, y: 0.36 } : { x: 0.76, y: 0.4 };
      camera.setViewOffset(
        width,
        height,
        (0.5 - focus.x) * width,
        (0.5 - focus.y) * height,
        width,
        height,
      );
      camera.updateProjectionMatrix();
      draw();
    },
    setPlaying(next) {
      if (isStill || next === isPlaying) return;
      isPlaying = next;
      last = null;
      judged = 0;
      slowness = 0;
      cancelAnimationFrame(frame);
      if (next) frame = requestAnimationFrame(tick);
    },
    lean(x, y) {
      pointer.x = x;
      pointer.y = y;
    },
    dispose() {
      isPlaying = false;
      cancelAnimationFrame(frame);
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return;
        item.geometry.dispose();
        [item.material].flat().forEach((material) => material.dispose());
      });
      renderer.dispose();
    },
  };
}
