import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
  type IUniform,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { LandmarkSpot } from "./map-city-landmarks";
import { PROPS } from "./map-city-shaders";
import { painted, type Part } from "./street-kit";

// What stands between the buildings of the maps' city: trees, and each city's landmark. Metres from
// the corner of their tile, like the buildings.

const TRUNK = "#6b4a35";
const LEAVES = ["#2f7a5c", "#3f9270"] as const;

function colored(geometry: BufferGeometry, color: string, glow = 0): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  const { count } = plain.getAttribute("position");
  const { r, g, b } = new Color().setStyle(color).convertLinearToSRGB();
  plain.setAttribute(
    "tint",
    new BufferAttribute(
      new Float32Array(Array.from({ length: count }, () => [r, g, b, glow]).flat()),
      4,
    ),
  );
  plain.deleteAttribute("uv");
  return plain;
}

/** Few enough triangles for thousands of them. */
function treeParts(): readonly BufferGeometry[] {
  return [
    colored(new ConeGeometry(0.55, 5, 4, 1, true).translate(0, 2.3, 0), TRUNK),
    colored(new IcosahedronGeometry(2.7, 0).scale(1, 0.95, 1).translate(0, 4.8, 0), LEAVES[0]),
    colored(new IcosahedronGeometry(1.9, 0).rotateY(0.7).translate(0.7, 6.9, 0.3), LEAVES[1]),
  ];
}

function propMesh(
  parts: readonly BufferGeometry[],
  spots: Float32Array,
  uniforms: Readonly<Record<string, IUniform>>,
): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const solid = mergeGeometries([...parts]);
  parts.forEach((part) => part.dispose());
  const geometry = new InstancedBufferGeometry();
  ["position", "normal", "tint"].forEach((name) =>
    geometry.setAttribute(name, solid.getAttribute(name)),
  );
  geometry.setAttribute("spot", new InstancedBufferAttribute(spots, 4));
  geometry.instanceCount = spots.length / 4;
  const material = new ShaderMaterial({
    vertexShader: PROPS.vertex,
    fragmentShader: PROPS.fragment,
    uniforms: { ...uniforms },
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

export const treesMesh = (spots: Float32Array, uniforms: Readonly<Record<string, IUniform>>) =>
  propMesh(treeParts(), spots, uniforms);

/** A landmark's parts, turned and stretched to its real size, on its real spot. */
export function landmarkMesh(
  parts: readonly Part[],
  {
    x,
    z,
    turn,
    size: [wide, high, deep],
  }: LandmarkSpot & { readonly x: number; readonly z: number },
  uniforms: Readonly<Record<string, IUniform>>,
) {
  const stand = new Matrix4()
    .makeRotationY((turn * Math.PI) / 180)
    .multiply(new Matrix4().makeScale(wide, high, deep));
  const pieces = parts.map((part) => {
    const solid = painted(part).applyMatrix4(stand);
    solid.deleteAttribute("color");
    return colored(solid, part.color, part.finish === "glow" ? 1 : 0);
  });
  return propMesh(pieces, new Float32Array([x, z, 1, 0]), uniforms);
}

export const toVector = (color: string): Vector3 => {
  const { r, g, b } = new Color().setStyle(color).convertLinearToSRGB();
  return new Vector3(r, g, b);
};
