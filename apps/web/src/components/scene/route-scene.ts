import {
  CurvePath,
  LineCurve3,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  TubeGeometry,
  Vector3,
} from "three";
import {
  FRAME,
  type Point,
  type RouteBoard,
  type RouteView,
} from "@/components/routing/route-board";
import { planCamera } from "./plan-camera";
import { buildBarriers, buildRouteStreet, GROUND } from "./route-models";
import { createStage } from "./stage";
import { createFinishes } from "./street-kit";
import { buildRider } from "./street-movers";

// The street board of a checked trip, live. It is drawn only while something on it moves.

const NIGHT = 0.36;
const TRIP_MS = 600;
const REPAIR_MS = 300;
const LONGEST_STEP_MS = 50;
const RIDER_SIZE = 0.72;
const LINE = { radius: 1.5, sides: 8, pieces: 160, color: "#5ce6a1" } as const;

export type RouteScene3D = {
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly dispose: () => void;
  /** Shows the street before or after the repairs. The trip there goes on from `travelled`. */
  readonly show: (view: RouteView, travelled: number) => void;
};

function buildTrip(points: readonly Point[]) {
  const spots = points
    .filter(([x, y], index) => {
      const [px, py] = points[index - 1] ?? [Infinity, Infinity];
      return Math.hypot(x - px, y - py) > 0.01;
    })
    .map(([x, y]) => new Vector3(x, GROUND + LINE.radius * 0.6, y));
  const path = new CurvePath<Vector3>();
  spots.slice(1).forEach((spot, index) => path.add(new LineCurve3(spots[index]!, spot)));
  const line = new Mesh(
    new TubeGeometry(path, LINE.pieces, LINE.radius, LINE.sides),
    new MeshBasicMaterial({ color: LINE.color, toneMapped: false }),
  );
  return { path, line, length: path.getLength() };
}

export async function createRouteScene(
  canvas: HTMLCanvasElement,
  { board, isStill }: { readonly board: RouteBoard; readonly isStill: boolean },
): Promise<RouteScene3D> {
  const stage = createStage(canvas, { x: 0, z: 0 });
  stage.fall(NIGHT);
  const finishes = createFinishes();
  const barriers = buildBarriers(finishes, board.barriers);
  const rider = buildRider(finishes);
  rider.group.scale.setScalar(RIDER_SIZE);
  const trips = {
    before: board.paths.before ? buildTrip(board.paths.before) : null,
    after: board.paths.after ? buildTrip(board.paths.after) : null,
  };
  const lines = Object.values(trips).flatMap((trip) => (trip ? [trip.line] : []));
  stage.scene.add(
    ...buildRouteStreet(finishes, board),
    ...barriers.map(({ group }) => group),
    ...lines,
    rider.group,
  );
  const camera = planCamera(FRAME);
  let view: RouteView = "after";
  let [travelled, mended] = [1, 1];
  let [frame, last] = [0, 0];
  let isSeen = false;

  function draw(isMoving = false): void {
    barriers.forEach(({ mend }, index) => mend(board.barriers[index]!.isRepaired ? mended : 0));
    const trip = trips[view];
    lines.forEach((line) => (line.visible = line === trip?.line && travelled > 0));
    // Without a route the traveler waits at the start.
    const { path, line, length } = trip ?? trips.after ?? trips.before!;
    const share = trip ? MathUtils.smoothstep(travelled, 0, 1) : 0;
    const all = line.geometry.index!.count;
    // Whole rings of the tube, so its end stays square.
    const ring = LINE.sides * 6;
    line.geometry.setDrawRange(0, Math.round((all / ring) * share) * ring);
    const at = path.getPointAt(share);
    const ahead = path.getTangentAt(Math.min(share, 0.999));
    rider.group.position.set(at.x, GROUND, at.z);
    rider.group.rotation.y = Math.atan2(ahead.x, ahead.z);
    rider.roll(share * length, isMoving);
    stage.renderer.render(stage.scene, camera);
  }

  const goal = () => (view === "after" ? 1 : 0);
  const isDone = () => mended === goal() && (travelled === 1 || !trips[view]);
  function tick(now: number): void {
    frame = 0;
    if (!isSeen) return;
    const elapsed = Math.min(now - last, LONGEST_STEP_MS);
    last = now;
    const step = elapsed / REPAIR_MS;
    mended = MathUtils.clamp(goal(), mended - step, mended + step);
    // The repairs are in place before anyone sets off.
    if (mended === goal()) travelled = Math.min(1, travelled + elapsed / TRIP_MS);
    const isMoving = !isDone();
    draw(isMoving);
    if (isMoving) frame = requestAnimationFrame(tick);
  }
  function play(): void {
    if (isStill) [mended, travelled] = [goal(), 1];
    if (!isSeen || isDone()) return draw();
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  draw();
  await stage.prepare(camera);
  return {
    resize() {
      stage.resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
      draw();
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      if (isSeen) play();
    },
    show(nextView, from) {
      view = nextView;
      travelled = from;
      play();
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      stage.dispose();
    },
  };
}
