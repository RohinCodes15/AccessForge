import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import { MercatorCoordinate } from "maplibre-gl";
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Camera,
  DataTexture,
  DoubleSide,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  NearestFilter,
  RGFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  WebGLRenderer,
} from "three";
import type { LandmarkSpot } from "./map-city-landmarks";
import type { BlockMesh } from "./map-city-mesh";
import { landmarkMesh, toVector, treesMesh } from "./map-city-props";
import { AIR, BLOCKS, LOOKUP_WIDTH } from "./map-city-shaders";
import { MOST_SIGNS, createSigns, type SignOnScreen, type SignSpot } from "./map-city-signs";
import type { Part } from "./street-kit";

// The buildings of a map as the site's night city, drawn by three.js inside the map's own picture.
// One mesh for each basemap tile. Drawn only when the map draws; a tile that arrives rises once.

const RISE_MS = 700;

/** Where a tile's mesh stands: its north-west corner on MapLibre's own plane, and one metre there. */
export type TilePlace = {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly metre: number;
  /** Metres from one side of the tile to the other. */
  readonly size: number;
};
/** Everything that changes with the camera, in metres and shares. */
export type CityView = {
  /** How many times taller than mapped the buildings are. */
  readonly rise: number;
  /** 0 from afar, 1 down in the streets. */
  readonly near: number;
  /** How far from the middle of the view anything is drawn. */
  readonly reach: number;
  /** The map's size in the page's pixels. */
  readonly width: number;
  readonly height: number;
};
/** What a building wears for the place in it: the number of its colour from 1, or 0 for none. */
export type PlaceMark = {
  readonly color: number;
  /** Pointed at. */
  readonly isLit: boolean;
  /** It is the top of the place's building, which wears the crown. */
  readonly isTop: boolean;
};
export type PlaceLookup = (building: number) => PlaceMark | null;

export type MapCityLayer = {
  /** A building's number in the mesh is its place in `mark`. */
  readonly add: (place: TilePlace, tile: TileMesh, trees: Float32Array, count: number) => void;
  /** Puts a landmark up in a tile, at these metres from its corner. */
  readonly addLandmark: (place: TilePlace, landmark: Landmark) => void;
  readonly drop: (key: string) => void;
  readonly mark: (key: string, lookup: PlaceLookup) => void;
  readonly mostSigns: number;
  /** Where signs would be on the screen now. Their metres count from `origin`. */
  readonly projectSigns: (origin: TilePlace, spots: readonly SignSpot[]) => readonly SignOnScreen[];
  readonly showSigns: (origin: TilePlace, spots: readonly SignSpot[]) => void;
  readonly remove: () => void;
};
export type Landmark = LandmarkSpot & {
  readonly x: number;
  readonly z: number;
  readonly parts: readonly Part[];
};
type Options = {
  readonly id: string;
  /** The layer it goes beneath. */
  readonly before: string | undefined;
  readonly placeColors: readonly string[];
  /** The places' symbols, in the order of their colours. */
  readonly pictures: readonly string[];
  readonly isStill: boolean;
  readonly viewAt: () => CityView;
};
/** Trees come up from this share of `near` on, in tiles this close to the middle of the view. */
const TREES = { from: 0.02, within: 0.5 } as const;
type Tile = {
  readonly place: TilePlace;
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly trees: Mesh<BufferGeometry, ShaderMaterial> | null;
  /** What it takes up, in metres and at its mapped height. */
  readonly box: Box3;
  readonly size: number;
  readonly lookup: DataTexture;
  readonly count: number;
  readonly bornAt: number;
};

type TileMesh = Omit<BlockMesh, "buildings">;
type PropMesh = Mesh<BufferGeometry, ShaderMaterial>;
/** The meshes count height in tenths of a metre (map-city-shaders.ts). */
const PER_METRE = 10;
/** Taller than any tree. */
const TREE_TOP_M = 20;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

function toGeometry({ place, facing, wall, index }: TileMesh): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("place", new BufferAttribute(place, 4));
  geometry.setAttribute("facing", new BufferAttribute(facing, 4, true));
  geometry.setAttribute("wall", new BufferAttribute(wall, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** Resolves once the city can be drawn without holding up the map. */
export async function createMapCityLayer(
  map: MapLibreMap,
  { id, before, placeColors, pictures, isStill, viewAt }: Options,
): Promise<MapCityLayer> {
  const scene = new Scene();
  const camera = new Camera();
  const tiles = new Map<string, Tile>();
  /** Tiles that the graphics chip does not have yet. */
  let unsent: readonly Tile[] = [];
  let renderer: WebGLRenderer | null = null;
  const landmarks = new Map<string, { readonly place: TilePlace; readonly mesh: PropMesh }>();
  const shared = { uNear: { value: 0 }, uPlaceColor: { value: placeColors.map(toVector) } };
  /** What each tile's meshes are placed with. */
  const ownUniforms = () => ({
    ...shared,
    uTile: { value: new Matrix4() },
    uRise: { value: 0 },
    uFocus: { value: new Vector3() },
  });
  const airGeometry = new BufferGeometry();
  airGeometry.setAttribute(
    "corner",
    new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2),
  );
  airGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  const air = new Mesh(
    airGeometry,
    new ShaderMaterial({
      vertexShader: AIR.vertex,
      fragmentShader: AIR.fragment,
      uniforms: { ...shared, uTile: { value: new Matrix4() }, uFocus: { value: new Vector3() } },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  air.frustumCulled = false;
  air.renderOrder = -1;
  scene.add(air);
  const signs = createSigns(pictures, () => map.triggerRepaint());
  let signOrigin: TilePlace | null = null;
  scene.add(signs.mesh);

  function blocksMesh(geometry: BufferGeometry, lookup: DataTexture | null): PropMesh {
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: BLOCKS.vertex,
        fragmentShader: BLOCKS.fragment,
        uniforms: { ...ownUniforms(), uPlaces: { value: lookup } },
        side: DoubleSide,
      }),
    );
    // The shader moves it where three.js cannot see.
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * One of each kind, to have their shaders built with. A shader goes with the last material that
   * uses it, so they stay as long as the layer.
   */
  const samples = new Group().add(
    blocksMesh(new BufferGeometry(), null),
    treesMesh(new Float32Array(4), ownUniforms()),
  );

  /** Has every shader built beforehand: the samples', and those of the haze and the signs. */
  async function warmUp(): Promise<void> {
    await Promise.all([
      renderer?.compileAsync(samples, camera, scene),
      renderer?.compileAsync(scene, camera),
    ]);
  }

  /** Stands a tile's metres on the map's plane, whose y runs south and whose z runs up. */
  function stand(target: Matrix4, projection: Matrix4, { x, y, metre }: TilePlace): void {
    target.set(metre, 0, 0, x, 0, 0, metre, y, 0, metre, 0, 0, 0, 0, 0, 1).premultiply(projection);
  }

  /**
   * Hands the next tile to the graphics chip before it is to be seen: all of them in the frame in
   * which the city appears would hold up the flight. Without a place yet, it draws nothing.
   */
  function sendNext({ drawingBufferWidth, drawingBufferHeight }: WebGL2RenderingContext): void {
    const [next, ...rest] = unsent;
    if (!renderer || !next) return;
    unsent = rest;
    const parts = new Group().add(...[next.mesh, next.trees].filter((part) => part !== null));
    parts.children.forEach((part) => (part.visible = true));
    renderer.resetState();
    renderer.setViewport(0, 0, drawingBufferWidth, drawingBufferHeight);
    renderer.render(parts, camera);
    renderer.resetState();
    scene.add(...parts.children);
    if (rest.length) map.triggerRepaint();
  }

  const projection = new Matrix4();
  const frustum = new Frustum();
  const layer: CustomLayerInterface = {
    id,
    type: "custom",
    renderingMode: "3d",
    onAdd(_, gl) {
      renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      // Asking every shader for its errors makes the page wait for the graphics chip.
      renderer.debug.checkShaderErrors = process.env.NODE_ENV === "development";
      renderer.autoClear = false;
    },
    render(gl, { defaultProjectionData }) {
      const { rise, near, reach, width, height } = viewAt();
      // Signs find their places with it before the first picture is drawn.
      projection.fromArray([...defaultProjectionData.mainMatrix]);
      if (!renderer || !tiles.size) return;
      if (rise <= 0) {
        sendNext(gl as WebGL2RenderingContext);
        return;
      }
      unsent = [];
      shared.uNear.value = near;
      const middle = MercatorCoordinate.fromLngLat(map.getCenter());
      const now = performance.now();
      let isRising = false;
      const put = ({ material }: PropMesh, place: TilePlace, height: number) => {
        const { uTile, uRise, uFocus } = material.uniforms;
        stand(uTile!.value, projection, place);
        uRise!.value = height;
        uFocus!.value.set(
          (middle.x - place.x) / place.metre,
          (middle.y - place.y) / place.metre,
          reach,
        );
        return uFocus!.value as Vector3;
      };
      tiles.forEach(({ place, mesh, trees, box, size, bornAt }) => {
        const age = isStill ? 1 : Math.min(1, (now - bornAt) / RISE_MS);
        isRising ||= age < 1;
        const focus = put(mesh, place, rise * easeOut(age));
        const risen = box.clone();
        risen.max.y *= rise;
        // Half of the tiles stand behind the camera or beside the view.
        mesh.visible = frustum
          .setFromProjectionMatrix(mesh.material.uniforms.uTile!.value)
          .intersectsBox(risen);
        if (!trees) return;
        const away = Math.hypot(
          Math.max(0, -focus.x, focus.x - size),
          Math.max(0, -focus.y, focus.y - size),
        );
        trees.visible = mesh.visible && near > TREES.from && away < reach * TREES.within;
        if (trees.visible) put(trees, place, rise * easeOut(age) * Math.min(1, near * 4));
      });
      landmarks.forEach(({ place, mesh }) => put(mesh, place, rise));
      const metre = middle.meterInMercatorCoordinateUnits();
      stand(air.material.uniforms.uTile!.value, projection, {
        key: "",
        x: middle.x,
        y: middle.y,
        metre,
        size: 0,
      });
      air.material.uniforms.uFocus!.value.set(0, 0, reach);
      if (signOrigin) stand(signs.tile, projection, signOrigin);
      signs.frame(rise, width, height);
      renderer.resetState();
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.render(scene, camera);
      renderer.resetState();
      if (isRising) map.triggerRepaint();
    },
    onRemove() {
      tiles.forEach(dispose);
      tiles.clear();
      landmarks.forEach(({ mesh }) => discard(mesh));
      landmarks.clear();
      samples.children.forEach((sample) => discard(sample as PropMesh));
      air.geometry.dispose();
      air.material.dispose();
      signs.dispose();
      // The picture belongs to the map, so only what three.js put there goes.
      renderer?.dispose();
      renderer = null;
    },
  };

  function discard(mesh: PropMesh): void {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  function dispose({ mesh, trees, lookup }: Tile): void {
    discard(mesh);
    if (trees) discard(trees);
    lookup.dispose();
  }

  map.addLayer(layer, before);
  await warmUp();
  return {
    add(place, blocks, spots, count) {
      const lookup = new DataTexture(
        new Uint8Array(LOOKUP_WIDTH * Math.max(1, Math.ceil(count / LOOKUP_WIDTH)) * 2),
        LOOKUP_WIDTH,
        Math.max(1, Math.ceil(count / LOOKUP_WIDTH)),
        RGFormat,
        UnsignedByteType,
      );
      lookup.minFilter = NearestFilter;
      lookup.magFilter = NearestFilter;
      lookup.needsUpdate = true;
      const mesh = blocksMesh(toGeometry(blocks), lookup);
      scene.add(mesh);
      const trees = spots.length ? treesMesh(spots, ownUniforms()) : null;
      if (trees) scene.add(trees);
      const { size } = place;
      const box = new Box3().setFromBufferAttribute(new BufferAttribute(blocks.place, 4));
      box.min.divideScalar(PER_METRE);
      box.max.divideScalar(PER_METRE);
      box.expandByPoint(new Vector3()).expandByPoint(new Vector3(size, TREE_TOP_M, size));
      const tile = { place, mesh, trees, box, size, lookup, count, bornAt: performance.now() };
      tiles.set(place.key, tile);
      unsent = [...unsent, tile];
      map.triggerRepaint();
    },
    addLandmark(place, landmark) {
      if (!renderer || landmarks.has(landmark.id)) return;
      const mesh = landmarkMesh(landmark.parts, landmark, ownUniforms());
      landmarks.set(landmark.id, { place, mesh });
      scene.add(mesh);
      map.triggerRepaint();
    },
    drop(key) {
      const tile = tiles.get(key);
      if (!tile) return;
      tiles.delete(key);
      unsent = unsent.filter((other) => other !== tile);
      dispose(tile);
    },
    mark(key, lookup) {
      const tile = tiles.get(key);
      const pixels = tile?.lookup.image.data;
      if (!tile || !pixels) return;
      for (let building = 0; building < tile.count; building += 1) {
        const mark = lookup(building);
        pixels[building * 2] = mark?.color ?? 0;
        // Read bit by bit in the shader.
        pixels[building * 2 + 1] = (mark?.isLit ? 1 : 0) + (mark?.isTop ? 2 : 0);
      }
      tile.lookup.needsUpdate = true;
      map.triggerRepaint();
    },
    mostSigns: MOST_SIGNS,
    projectSigns(origin, spots) {
      stand(signs.tile, projection, origin);
      return signs.project(spots, viewAt());
    },
    showSigns(origin, spots) {
      signOrigin = origin;
      signs.show(spots);
      map.triggerRepaint();
    },
    remove() {
      // The map may be gone already, and its layers with it.
      if (map.style && map.getLayer(id)) map.removeLayer(id);
    },
  };
}
