import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Object3D,
  type Raycaster,
  type CanvasTexture,
  type Texture,
  type Vector3,
} from "three";
import { clamp, snap } from "@/components/home/block-story";
import type { Act, Story } from "@/components/home/how-it-works";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { buildLamp } from "./street-greenery";
import { assemble, box, drawnTexture, type Finishes } from "./street-kit";

// What the three stations of "how it works" share: the sidewalk with its numbered lamps, labels,
// and the ways things pop up, fall and spread. Each station has a file of its own.

/** How the pointer looks over something: the glass of the second station is a pointer itself. */
export type Cursor = "" | "pointer" | "grab" | "grabbing" | "none";
export type Station<Shown = Story> = {
  readonly group: Group;
  /** Shows what has been done so far; if `isSudden`, as if it had been so for long. */
  readonly show: (story: Shown, isSudden: boolean) => void;
  /** Moves on by some seconds. `time` counts from the moment its lamp struck. */
  readonly play: (seconds: number, time: number) => void;
  /** What the pointer is over, or null once it is gone. */
  readonly point: (sight: Raycaster | null) => Cursor;
  readonly press: (sight: Raycaster) => void;
  /** Lets go of what was pressed, which does what it stands for. */
  readonly release: () => void;
  /** Lets go of it without doing anything. */
  readonly cancel: () => void;
  /** Pictures that come up only later, to be got ready with the rest. */
  readonly pictures: readonly Texture[];
};
export type Kit = { readonly finishes: Finishes; readonly spot: CanvasTexture };
export type Supplies = Kit & {
  /** One photo of each thing that can be reported. */
  readonly photos: readonly HTMLImageElement[];
  /** Tells what the reader has done in the scene itself. */
  readonly onAct: (act: Act) => void;
};

export const INK = "#eef3ee";
export const DARK = "#142229";
export const GOLD = STAGE_COLORS.lamp;
export const CORAL = "#ff7d68";
export const GREEN = "#3fbf87";
export const FONT = "'Hubot Sans', 'Helvetica Neue', sans-serif";
/** From one lamp to the next. */
export const SPACING = 220;

/** Grows from nothing with a small overshoot, starting at `at`. */
export const popped = (time: number, at: number, length = 0.6) =>
  Math.max(0.001, snap(clamp((time - at) / length)));
/** How high something falling still is, from 1 to 0, with two small bounces. */
export const falling = (time: number, at: number, length = 0.75) => {
  const share = clamp((time - at) / length);
  return Math.abs(Math.cos(share * Math.PI * 2.5)) * (1 - share) ** 1.7;
};
/** When something `falling` first touches the ground, as a share of its length. */
export const LANDS_AT = 0.2;
export const during = (time: number, from: number, to: number) =>
  clamp((time - from) / (to - from));

/** Where the pointer's line of sight meets something, or null when it goes past it. */
export const spotOn = (sight: Raycaster | null, target: Object3D): Vector3 | null =>
  sight?.intersectObject(target, false)[0]?.point ?? null;
export const isOn = (sight: Raycaster | null, target: Object3D): boolean =>
  spotOn(sight, target) !== null;

/** An unseen box that is kinder to the pointer than the exact shape of what it stands for. */
export function reach([w, h, d]: readonly [number, number, number]): Mesh {
  const { geometry } = box([w, h, d], [0, 0, 0], INK);
  const target = new Mesh(geometry, new MeshBasicMaterial());
  target.visible = false;
  return target;
}

/** One long sidewalk for all of them. */
export function buildSidewalk(finishes: Finishes, stations: number, spacing: number): Group {
  const [wide, middle] = [spacing * (stations - 1) + 124, (spacing * (stations - 1)) / 2];
  return assemble(
    [
      box([wide, 5, 72], [middle, -5, 0], "#7d9296", { finish: "paving", bevel: 2 }),
      box([wide + 0.6, 1.6, 72.6], [middle, -6.4, 0], "#a3b3b3", { bevel: 0.6 }),
    ],
    finishes,
  );
}

function buildPlate(finishes: Finishes, number: number): Group {
  const digit = drawnTexture(64, 64, (pen) => {
    pen.fillStyle = DARK;
    pen.font = `800 50px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(String(number), 32, 35);
  });
  const face = flat(digit, 10, 10);
  face.position.set(-50, 24, -15.6);
  const plate = assemble([box([11, 12, 1.2], [-50, 18, -16.4], INK, { bevel: 0.6 })], finishes);
  plate.add(face);
  return plate;
}

/** How bright a lamp is on its way from 0 to 1: two short flickers, then steady. */
export const flickering = (share: number) =>
  share * (share < 1 && share > 0 ? 0.55 + 0.45 * Math.cos(share * Math.PI * 4) : 1);

/** The lamp of one station, with its number on the post if it has one. */
export function buildPost({ finishes, spot }: Kit, number?: number) {
  const lamp = buildLamp(finishes, spot);
  lamp.group.position.set(-50, 0, -18);
  lamp.group.scale.setScalar(1.36);
  lamp.group.rotation.y = -0.35;
  lamp.group.children.forEach((part) => {
    // Its pool of light ends on the sidewalk, not at the edge of the picture.
    if (part instanceof Mesh && part.material.blending === AdditiveBlending)
      part.scale.setScalar(0.55);
  });
  const group = new Group();
  group.add(lamp.group);
  if (number) group.add(buildPlate(finishes, number));
  return {
    group,
    /** Comes on as every lamp of this site does. */
    strike: (time: number) => lamp.shine(flickering(clamp(time / 0.9))),
  };
}

export const flat = (texture: Texture, width: number, height: number) =>
  new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({ map: texture, transparent: true }),
  );

const TAG = { height: 112, letters: 56, padding: 46 } as const;

/** Words on a pill, for a label over something. */
export function drawTag(words: string, isLit = false): Texture {
  const measure = document.createElement("canvas").getContext("2d");
  if (measure) measure.font = `800 ${TAG.letters}px ${FONT}`;
  const width = Math.ceil((measure?.measureText(words).width ?? 200) + TAG.padding * 2);
  return drawnTexture(width, TAG.height, (pen) => {
    pen.fillStyle = isLit ? GOLD : INK;
    pen.beginPath();
    pen.roundRect(2, 2, width - 4, TAG.height - 4, TAG.height / 2);
    pen.fill();
    pen.fillStyle = isLit ? "#2a1800" : DARK;
    pen.font = `800 ${TAG.letters}px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(words, width / 2, TAG.height / 2 + 4);
  });
}

/** A label that always faces the reader and is never hidden behind anything. */
export function buildTag(texture: Texture, tall: number) {
  const sprite = new Sprite(
    new SpriteMaterial({ map: texture, depthTest: false, toneMapped: false }),
  );
  sprite.renderOrder = 5;
  return {
    sprite,
    /** `size` from 0 to 1. */
    show(size: number, picture: Texture = texture) {
      const { width, height } = picture.image as HTMLCanvasElement;
      sprite.material.map = picture;
      sprite.scale.set((tall * size * width) / height, tall * size, 1);
      sprite.visible = size > 0.01;
    },
  };
}

/** A ring of light that runs out from where something lands. */
export function buildRing(color: string) {
  const ring = new Mesh(
    new RingGeometry(0.86, 1, 48),
    new MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false }),
  );
  return {
    ring,
    spread(time: number, size: number) {
      const share = during(time, 0, 0.75);
      ring.visible = share > 0 && share < 1;
      ring.scale.setScalar(size * (0.5 + share * 1.6));
      ring.material.opacity = (1 - share) ** 1.5;
    },
  };
}
