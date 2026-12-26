import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type Material,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seededRandom } from "@/lib/random";

// A small kit for building the street's models: coloured solids that are merged by finish, so a
// whole library is drawn in a handful of calls. Units are the story's: about 15 cm each.

export type Finish = "matte" | "stone" | "brick" | "siding" | "paving" | "metal" | "glow";
export type At = readonly [x: number, y: number, z: number];
export type Part = {
  readonly geometry: BufferGeometry;
  readonly color: string;
  readonly finish: Finish;
};
type Look = {
  readonly finish?: Finish;
  /** Radians about x, y and z, turned about the foot of the part. */
  readonly turn?: At;
  /** Rounds the edges, so they catch the light. */
  readonly bevel?: number;
};

// A street has thousands of these parts, all built while the page starts. So the shapes below are
// worked out once, and three.js's own helpers, which turn every normal even for a plain move, are
// left out.

/** Moves every point. A move leaves the normals as they are. */
function shift(geometry: BufferGeometry, [x, y, z]: At): BufferGeometry {
  const points = geometry.getAttribute("position").array;
  for (let index = 0; index < points.length; index += 3) {
    points[index]! += x;
    points[index + 1]! += y;
    points[index + 2]! += z;
  }
  return geometry;
}

const once = <Value>(make: () => Value): (() => Value) => {
  let made: { readonly value: Value } | undefined;
  return () => (made ??= { value: make() }).value;
};

/** Steps along each edge of a box: two round it off at either end, one is the flat between. */
const EDGE_STEPS = 5;
/** For every point of a rounded box: the corner it belongs to, and which way it faces. */
const roundedPoints = once(() => {
  const plain = new BoxGeometry(1, 1, 1, EDGE_STEPS, EDGE_STEPS, EDGE_STEPS).toNonIndexed();
  const points = plain.getAttribute("position").array;
  const corners = Float32Array.from(points, Math.sign);
  const inset = 0.5 / EDGE_STEPS;
  const normals = new Float32Array(points.length);
  const normal = new Vector3();
  for (let index = 0; index < points.length; index += 3)
    normal
      .fromArray(points, index)
      .addScaledVector(new Vector3().fromArray(corners, index), -inset)
      .normalize()
      .toArray(normals, index);
  return { corners, normals };
});

function roundedBox(size: At, radius: number): BufferGeometry {
  const { corners, normals } = roundedPoints();
  const points = new Float32Array(corners.length);
  for (let index = 0; index < points.length; index += 1)
    points[index] = corners[index]! * (size[index % 3]! / 2 - radius) + normals[index]! * radius;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals.slice(), 3));
  return geometry;
}

function placed(geometry: BufferGeometry, at: At, color: string, look: Look): Part {
  if (look.turn) {
    const [rx, ry, rz] = look.turn;
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz);
  }
  shift(geometry, at);
  return { geometry, color, finish: look.finish ?? "matte" };
}

/** A box standing on `at`, the middle of its foot. */
export function box([w, h, d]: At, at: At, color: string, look: Look = {}): Part {
  const geometry = look.bevel
    ? roundedBox([w, h, d], Math.min(look.bevel, w / 2.1, h / 2.1, d / 2.1))
    : new BoxGeometry(w, h, d);
  return placed(shift(geometry, [0, h / 2, 0]), at, color, look);
}

/** A round post, cone or disc standing on `at`. */
export function post(
  [top, foot, h]: At,
  at: At,
  color: string,
  look: Look & { readonly sides?: number } = {},
): Part {
  const geometry = new CylinderGeometry(top, foot, h, look.sides ?? 16);
  return placed(shift(geometry, [0, h / 2, 0]), at, color, look);
}

export function ball(radius: number, at: At, color: string, look: Look = {}): Part {
  return placed(new SphereGeometry(radius, 14, 10), at, color, look);
}

/** A bar from one point to another. */
export function bar(from: At, to: At, thickness: number, color: string, look: Look = {}): Part {
  const [a, b] = [new Vector3(...from), new Vector3(...to)];
  const geometry = new CylinderGeometry(thickness / 2, thickness / 2, a.distanceTo(b), 8);
  geometry.rotateX(Math.PI / 2).lookAt(b.clone().sub(a));
  return placed(geometry, a.lerp(b, 0.5).toArray(), color, look);
}

/** A flat outline (x to the side, y up) pushed back through `depth`, starting at `at`. */
export function slice(
  outline: readonly (readonly [number, number])[],
  depth: number,
  at: At,
  color: string,
  look: Look = {},
): Part {
  const shape = new Shape();
  outline.forEach(([x, y], index) => (index ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  return placed(new ExtrudeGeometry(shape, { depth, bevelEnabled: false }), at, color, look);
}

const ballPoints = once(() => new IcosahedronGeometry(1, 2).getAttribute("position").array);

/** A leafy or rocky lump: a ball with its surface pushed in and out. */
export function lump(radius: number, at: At, color: string, seed: number): Part {
  const unit = ballPoints();
  const points = new Float32Array(unit.length);
  for (let index = 0; index < unit.length; index += 3) {
    const [x, y, z] = [unit[index]!, unit[index + 1]!, unit[index + 2]!];
    // The same place always moves the same way, so the triangles stay joined.
    const push =
      Math.sin(x * 3.4 * 1.7 + seed) *
      Math.sin(y * 3.4 * 2.1 + seed * 2) *
      Math.sin(z * 3.4 * 1.9 - seed);
    const reach = radius * (1 + push * 0.16);
    points[index] = x * reach;
    points[index + 1] = y * reach * 0.88;
    points[index + 2] = z * reach;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return placed(geometry, at, color, {});
}

const TILE = 24;

/** Lays the finish's texture over a part by where it stands, so it never stretches. */
function mapToWorld(geometry: BufferGeometry): void {
  const points = geometry.getAttribute("position").array;
  const normals = geometry.getAttribute("normal").array;
  const uv = new Float32Array((points.length / 3) * 2);
  for (let from = 0, to = 0; from < points.length; from += 3, to += 2) {
    const isFlat = Math.abs(normals[from + 1]!) > 0.6;
    const isSide = Math.abs(normals[from]!) > 0.6;
    uv[to] = points[isFlat || !isSide ? from : from + 2]! / TILE;
    uv[to + 1] = points[isFlat ? from + 2 : from + 1]! / TILE;
  }
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
}

/** The part without an index, with its colour on every corner, ready to be merged. */
export function painted({ geometry, color }: Part): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  const { r, g, b } = new Color(color);
  const { count } = plain.getAttribute("position");
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < colors.length; index += 3) {
    colors[index] = r;
    colors[index + 1] = g;
    colors[index + 2] = b;
  }
  plain.setAttribute("color", new BufferAttribute(colors, 3));
  mapToWorld(plain);
  plain.clearGroups();
  return plain;
}

export type Finishes = Readonly<Record<Finish, Material>>;

/** Joins parts placed in street coordinates into one object that turns and scales about `pivot`. */
export function assemble(parts: readonly Part[], finishes: Finishes, pivot: At = [0, 0, 0]): Group {
  const group = new Group();
  group.position.set(...pivot);
  const used = [...new Set(parts.map(({ finish }) => finish))];
  for (const finish of used) {
    const pieces = parts.filter((part) => part.finish === finish).map(painted);
    const geometry = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    shift(geometry, [-pivot[0], -pivot[1], -pivot[2]]);
    const mesh = new Mesh(geometry, finishes[finish]);
    mesh.castShadow = finish !== "glow" && finish !== "paving";
    mesh.receiveShadow = finish !== "glow";
    group.add(mesh);
  }
  return group;
}

export function drawnTexture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser could not make a canvas for the street's textures");
  draw(pen);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const grey = (value: number) => `rgb(${value} ${value} ${value})`;

function speckle(pen: CanvasRenderingContext2D, count: number, strength: number, seed: number) {
  const random = seededRandom(seed);
  for (let index = 0; index < count; index += 1) {
    pen.fillStyle = random() > 0.5 ? `rgb(255 255 255 / ${strength})` : `rgb(0 0 0 / ${strength})`;
    const size = 1 + random() * 3;
    pen.fillRect(random() * 256, random() * 256, size, size);
  }
}

/** The finishes are white and grey: each part brings its own colour. */
const TEXTURES = {
  stone: (pen: CanvasRenderingContext2D) => {
    pen.fillStyle = grey(246);
    pen.fillRect(0, 0, 256, 256);
    speckle(pen, 700, 0.05, 3);
    pen.fillStyle = "rgb(0 0 0 / 0.13)";
    for (let row = 0; row < 4; row += 1) {
      pen.fillRect(0, row * 64, 256, 2);
      for (const x of [0, 128]) pen.fillRect(x + (row % 2) * 64, row * 64, 2, 64);
    }
  },
  brick: (pen: CanvasRenderingContext2D) => {
    const random = seededRandom(7);
    pen.fillStyle = grey(168);
    pen.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 16; row += 1) {
      for (let column = -1; column < 8; column += 1) {
        pen.fillStyle = grey(206 + Math.round(random() * 49));
        pen.fillRect(column * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14);
      }
    }
  },
  siding: (pen: CanvasRenderingContext2D) => {
    for (let row = 0; row < 10; row += 1) {
      const top = row * 25.6;
      const shade = pen.createLinearGradient(0, top, 0, top + 25.6);
      shade.addColorStop(0, grey(150));
      shade.addColorStop(0.16, grey(255));
      shade.addColorStop(1, grey(224));
      pen.fillStyle = shade;
      pen.fillRect(0, top, 256, 26);
    }
  },
  paving: (pen: CanvasRenderingContext2D) => {
    pen.fillStyle = grey(240);
    pen.fillRect(0, 0, 256, 256);
    speckle(pen, 1600, 0.06, 5);
    pen.fillStyle = "rgb(0 0 0 / 0.38)";
    pen.fillRect(0, 0, 256, 3);
    pen.fillRect(0, 0, 3, 256);
  },
} as const;

function texture(name: keyof typeof TEXTURES): CanvasTexture {
  const made = drawnTexture(256, 256, TEXTURES[name]);
  made.wrapS = RepeatWrapping;
  made.wrapT = RepeatWrapping;
  return made;
}

export function createFinishes(): Finishes {
  const solid = (roughness: number, metalness = 0, name?: keyof typeof TEXTURES) =>
    new MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
      map: name ? texture(name) : null,
    });
  return {
    matte: solid(0.82),
    stone: solid(0.7, 0, "stone"),
    brick: solid(0.9, 0, "brick"),
    siding: solid(0.75, 0, "siding"),
    paving: solid(0.92, 0, "paving"),
    metal: solid(0.34, 0.6),
    glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}
