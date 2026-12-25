import { boxFaces, project } from "@/components/home/iso";
import { FRAME, HALF, type Point, type RouteBoard, type RouteView } from "./route-board";

const GROUND = boxFaces({ x: -HALF, y: -HALF, width: HALF * 2, depth: HALF * 2, height: 9 }, -9);
const SOIL = boxFaces({ x: -HALF, y: -HALF, width: HALF * 2, depth: HALF * 2, height: 13 }, -22);
const toPath = (points: readonly Point[]) =>
  `M${points.map(([x, y]) => project(x, y).join(" ")).join("L")}`;

/** The flat street board: stands in for the 3D one, and stays where that is not available. */
export function RouteDrawing({
  board,
  view,
}: {
  readonly board: RouteBoard;
  readonly view: RouteView;
}) {
  const points = board.paths[view];
  const trip = points ? toPath(points) : null;
  const streets = board.streets.map(toPath).join("");
  const [startX, startY] = project(...board.ends[0]);
  return (
    <svg
      aria-hidden="true"
      viewBox={`${FRAME.left} ${FRAME.top} ${FRAME.width} ${FRAME.height}`}
      className="absolute inset-0 size-full"
    >
      <path d={SOIL.left} fill="#5a4030" />
      <path d={SOIL.right} fill="#4a3427" />
      <path d={GROUND.left} fill="#2a5f49" />
      <path d={GROUND.right} fill="#24523f" />
      <path d={GROUND.roof} fill="#2f6e53" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={streets} stroke="#2a3a43" strokeWidth={21} />
        <path d={streets} stroke="#8ba0a2" strokeWidth={10} />
        {trip ? (
          <path
            d={trip}
            strokeWidth={3.5}
            pathLength={1}
            className="af-route-line stroke-success"
          />
        ) : null}
      </g>
      {trip ? (
        <circle
          r={5}
          className="af-route-token fill-lamp stroke-abyss"
          strokeWidth={1.5}
          style={{ offsetPath: `path("${trip}")` }}
        />
      ) : (
        <circle
          cx={startX}
          cy={startY}
          r={5}
          className="fill-lamp stroke-abyss"
          strokeWidth={1.5}
        />
      )}
    </svg>
  );
}
