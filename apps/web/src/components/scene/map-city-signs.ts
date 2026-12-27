import {
  BufferAttribute,
  CanvasTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector4,
} from "three";

// The kinds of places as 3D symbols that stand on the roofs of the maps' city. Each is a picture
// that always faces the reader and keeps its size, fixed to the roof of its building.

/** Where a sign stands: metres from the signs' origin, and the row of its picture. */
export type SignSpot = {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly picture: number;
};
export type SignOnScreen = SignSpot & { readonly at: readonly [x: number, y: number] };

const PICTURE_PX = 128;
export const SIGN_PX = 40;
/** More would crowd the map: a clinic can have dozens of buildings in one view. */
export const MOST_SIGNS = 40;

const VERTEX = /* glsl */ `
  attribute vec2 corner;
  attribute vec4 spot;
  uniform mat4 uTile;
  uniform float uRise;
  uniform vec2 uSize;
  uniform float uPictures;
  varying vec2 vAt;
  void main() {
    vec4 at = uTile * vec4(spot.x, spot.y * uRise + 0.5, spot.z, 1.0);
    // Its foot is on the roof, a little nearer than the roof itself.
    at.xy += vec2(corner.x - 0.5, corner.y - 0.12) * uSize * at.w;
    at.z -= 0.0006 * at.w;
    gl_Position = at;
    vAt = vec2((spot.w + corner.x) / uPictures, corner.y);
  }
`;
const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  varying vec2 vAt;
  void main() {
    vec4 color = texture2D(uAtlas, vAt);
    if (color.a < 0.02) discard;
    gl_FragColor = color;
  }
`;

/** The pictures side by side. Calls back once all are there. */
function atlasOf(pictures: readonly string[], onReady: () => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = PICTURE_PX * pictures.length;
  canvas.height = PICTURE_PX;
  const texture = new CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  Promise.all(
    pictures.map(async (address) => {
      const image = new Image();
      image.src = address;
      await image.decode();
      return image;
    }),
  )
    .then((images) => {
      const pen = canvas.getContext("2d");
      images.forEach((image, index) =>
        pen?.drawImage(image, index * PICTURE_PX, 0, PICTURE_PX, PICTURE_PX),
      );
      texture.needsUpdate = true;
      onReady();
    })
    // The crowns and the names under the pointer say the same.
    .catch((error: unknown) => console.error("The places' signs did not load", error));
  return texture;
}

export function createSigns(pictures: readonly string[], onReady: () => void) {
  const atlas = atlasOf(pictures, onReady);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    "corner",
    new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  // One buffer for good: three.js remembers the size of the first one it draws.
  const places = new InstancedBufferAttribute(new Float32Array(MOST_SIGNS * 4), 4);
  geometry.setAttribute("spot", places);
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTile: { value: new Matrix4() },
      uRise: { value: 0 },
      uSize: { value: new Vector2() },
      uPictures: { value: pictures.length },
      uAtlas: { value: atlas },
    },
    side: DoubleSide,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const size = material.uniforms.uSize!.value as Vector2;
  const tile = material.uniforms.uTile!.value as Matrix4;

  return {
    mesh,
    /** The matrix that stands the signs' metres in the picture. */
    tile,
    frame(rise: number, width: number, height: number): void {
      material.uniforms.uRise!.value = rise;
      size.set((SIGN_PX * 2) / width, (SIGN_PX * 2) / height);
    },
    /** Where the middle of each sign is on the screen; those behind the camera are left out. */
    project(
      spots: readonly SignSpot[],
      {
        rise,
        width,
        height,
      }: { readonly rise: number; readonly width: number; readonly height: number },
    ): readonly SignOnScreen[] {
      const at = new Vector4();
      return spots.flatMap((spot) => {
        at.set(spot.x, spot.height * rise + 0.5, spot.z, 1).applyMatrix4(tile);
        if (at.w <= 0) return [];
        const [x, y] = [at.x / at.w, at.y / at.w];
        if (Math.abs(x) > 1 || Math.abs(y) > 1) return [];
        return [
          {
            ...spot,
            at: [((x + 1) / 2) * width, ((1 - y) / 2) * height - SIGN_PX * 0.38] as const,
          },
        ];
      });
    },
    show(spots: readonly SignSpot[]): void {
      // In the order they are given: the far ones first, so that a nearer sign covers them.
      const shown = spots.slice(0, MOST_SIGNS);
      places.set(shown.flatMap(({ x, z, height, picture }) => [x, height, z, picture]));
      places.needsUpdate = true;
      geometry.instanceCount = shown.length;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
      atlas.dispose();
    },
  };
}
