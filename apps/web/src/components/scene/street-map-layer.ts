import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import { MercatorCoordinate } from "maplibre-gl";
import {
  Camera,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from "three";
import { MOST_MODELS, modelWidthM, type Standing } from "@/components/barriers/map-models";
import type { StageLook } from "@/lib/repair-stage";
import { CURB } from "@/components/home/story-path";
import { BLOCK_WIDTH, buildCurb } from "./curb-models";
import { box, createFinishes, painted } from "./street-kit";

// The barriers of a map as models on its ground, drawn by three.js in the map's own picture. Each
// kind is one set of copies, so a full screen of them costs little more than one. Drawn only when
// the map draws.

/** New barriers can bring a new layer while the last one is still getting ready. */
let layersMade = 0;
/** Turned so that the road side faces the way the map is first looked at. */
const TURN = new Matrix4().makeRotationY(-0.35);
/** The models stand on y, the map on z, and its y runs south. */
const UPRIGHT = new Matrix4().makeRotationX(Math.PI / 2);
const LIFT = new Matrix4().makeTranslation(0, CURB + 2.6, 0);

export type MapModelLayer = {
  readonly stand: (models: readonly Standing[]) => void;
  readonly remove: () => void;
};
type Kind = {
  readonly copies: readonly { readonly mesh: InstancedMesh; readonly part: Matrix4 }[];
};

/** Resolves once the models can be drawn without holding up the map. */
export async function createMapModelLayer(map: MapLibreMap): Promise<MapModelLayer> {
  layersMade += 1;
  const id = `af-barrier-models-${layersMade}`;
  const scene = new Scene();
  const sun = new DirectionalLight("#fff0d8", 2.6);
  sun.position.set(-0.5, 0.9, 0.8);
  scene.add(sun, new HemisphereLight("#cfe6f2", "#3a4a52", 2.1));
  const camera = new Camera();
  const finishes = createFinishes();
  // Nothing around it to mirror here, and bare metal without that is black.
  if (finishes.metal instanceof MeshStandardMaterial) finishes.metal.metalness = 0;
  const kinds = new Map<StageLook, Kind>();
  let models: readonly Standing[] = [];
  let renderer: WebGLRenderer | null = null;
  /** The map's own numbers are too large for a model, so its place is told from a spot nearby. */
  let origin = MercatorCoordinate.fromLngLat(map.getCenter());
  let placedAt: number | null = null;
  // Striped boards and warning lamps bring materials of their own, without painted corners. A shader
  // goes with the last material that uses it, so these stay as long as the layer.
  const uncolored = [
    new MeshStandardMaterial(),
    new MeshStandardMaterial({ map: (finishes.stone as MeshStandardMaterial).map }),
  ];
  /** Set while the swatches wait to be drawn. */
  let onDrawn: (() => void) | null = null;
  const [spot, copy] = [new Matrix4(), new Matrix4()];

  function kindOf(look: StageLook): Kind {
    const known = kinds.get(look);
    if (known) return known;
    const copies = buildCurb(finishes, look, { isThin: true }).flatMap((group) => {
      group.updateMatrixWorld(true);
      const meshes: Mesh<BufferGeometry, Material>[] = [];
      group.traverseVisible((part) => {
        if (part instanceof Mesh) meshes.push(part);
      });
      return meshes.map(({ geometry, material, matrixWorld }) => {
        const mesh = new InstancedMesh(geometry, material, MOST_MODELS);
        mesh.count = 0;
        mesh.frustumCulled = false;
        scene.add(mesh);
        return { mesh, part: matrixWorld.clone() };
      });
    });
    const kind = { copies };
    kinds.set(look, kind);
    return kind;
  }

  /** Puts every copy in its place, in metres from `origin`. Moving the map changes none of it. */
  function place(zoom: number): void {
    if (placedAt === zoom) return;
    placedAt = zoom;
    origin = MercatorCoordinate.fromLngLat(map.getCenter());
    const metre = origin.meterInMercatorCoordinateUnits();
    kinds.forEach(({ copies }, look) => {
      const same = models.filter((model) => model.look === look);
      same.forEach(({ at }, index) => {
        const { x, y } = MercatorCoordinate.fromLngLat(at);
        const size = modelWidthM(zoom, at.lat) / BLOCK_WIDTH;
        spot
          .makeTranslation((x - origin.x) / metre, 0, (y - origin.y) / metre)
          .multiply(TURN)
          .scale(new Vector3(size, size, size))
          .multiply(LIFT);
        copies.forEach(({ mesh, part }) =>
          mesh.setMatrixAt(index, copy.multiplyMatrices(spot, part)),
        );
      });
      copies.forEach(({ mesh }) => {
        mesh.count = same.length;
        mesh.instanceMatrix.needsUpdate = true;
      });
    });
  }

  /**
   * Has the shaders built and used once beforehand, one for each finish: every model is made of
   * these. The first use is the slow one. The swatches have no size, so nobody sees them.
   */
  async function warmUp(): Promise<void> {
    const swatches = new Group();
    [...Object.values(finishes), ...uncolored].forEach((finish) =>
      swatches.add(new InstancedMesh(painted(box([1, 1, 1], [0, 0, 0], "#ffffff")), finish, 1)),
    );
    swatches.children.forEach((swatch) => {
      swatch.frustumCulled = false;
      // Without this they would stand in the middle of the view for one frame.
      if (swatch instanceof InstancedMesh) swatch.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
    });
    await renderer?.compileAsync(swatches, camera, scene);
    scene.add(swatches);
    await new Promise<void>((resolve) => {
      onDrawn = resolve;
      map.triggerRepaint();
    });
    scene.remove(swatches);
    swatches.children.forEach((swatch) => {
      if (!(swatch instanceof InstancedMesh)) return;
      swatch.geometry.dispose();
      swatch.dispose();
    });
  }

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
      const zoom = map.getZoom();
      if (renderer && onDrawn) {
        renderer.resetState();
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        renderer.render(scene, camera);
        renderer.resetState();
        onDrawn();
        onDrawn = null;
        return;
      }
      if (!renderer || !models.length || modelWidthM(zoom, map.getCenter().lat) === 0) return;
      place(zoom);
      const metre = origin.meterInMercatorCoordinateUnits();
      camera.projectionMatrix
        .fromArray([...defaultProjectionData.mainMatrix])
        .multiply(new Matrix4().makeTranslation(origin.x, origin.y, 0))
        .multiply(new Matrix4().makeScale(metre, -metre, metre))
        .multiply(UPRIGHT);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      // Larger than life, they would stick in the walls beside them. A marker is never hidden by a
      // building either.
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.resetState();
    },
    onRemove() {
      scene.traverse((part) => {
        if (part instanceof InstancedMesh) {
          part.geometry.dispose();
          part.dispose();
        }
      });
      [...Object.values(finishes), ...uncolored].forEach((finish) => finish.dispose());
      // The picture belongs to the map, so only what three.js put there goes.
      renderer?.dispose();
      renderer = null;
    },
  };
  map.addLayer(layer);
  await warmUp();
  return {
    stand(next) {
      models = next;
      placedAt = null;
      next.forEach(({ look }) => kindOf(look));
      map.triggerRepaint();
    },
    remove() {
      // The map may be gone already, and its layers with it.
      if (map.style && map.getLayer(id)) map.removeLayer(id);
    },
  };
}
