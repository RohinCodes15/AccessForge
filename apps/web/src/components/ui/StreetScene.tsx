// Small night streets for empty, error and missing pages. Decorative: the text beside them says
// what happened.

export type StreetSceneKind = "empty" | "error" | "missing";

const LAMP_XS = [58, 160, 262] as const;
const GROUND_Y = 128;
/** Far buildings: x, width, height. */
const BLOCKS = [
  [8, 30, 34],
  [40, 22, 52],
  [84, 34, 40],
  [122, 20, 64],
  [176, 28, 46],
  [208, 22, 30],
  [234, 18, 58],
  [282, 32, 42],
] as const;

function Lamp({ x, isLit, isStriking }: { x: number; isLit: boolean; isStriking: boolean }) {
  return (
    <g>
      {isLit || isStriking ? (
        <path
          d={`M${x + 11} 46L${x - 22} ${GROUND_Y}H${x + 60}L${x + 27} 46z`}
          className={
            isStriking ? "af-lamp-retry fill-[url(#af-lamplight)]" : "fill-[url(#af-lamplight)]"
          }
        />
      ) : null}
      <path
        d={`M${x} ${GROUND_Y}V52a12 12 0 0 1 12-12h4`}
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        className="stroke-control"
      />
      <rect
        x={x + 10}
        y={38}
        width={18}
        height={8}
        rx={4}
        className={isLit ? "fill-lamp" : "fill-control"}
      />
    </g>
  );
}

/** Nothing here yet: an empty pavement with a place for the first pin. */
function EmptySpot() {
  return (
    <path
      d="M132 118s-15-13-15-25a15 15 0 0 1 30 0c0 12-15 25-15 25z"
      fill="none"
      strokeWidth={3}
      strokeDasharray="5 5"
      strokeLinecap="round"
      className="stroke-ink"
    />
  );
}

/** The road breaks off, and a sign says so. */
function RoadEnd() {
  return (
    <g>
      <path d={`M196 ${GROUND_Y}l9 9-7 8 10 15h124V${GROUND_Y}z`} className="fill-surface" />
      <path
        d={`M214 ${GROUND_Y}H318`}
        strokeWidth={3}
        strokeDasharray="3 9"
        strokeLinecap="round"
        className="stroke-muted"
      />
      <path d={`M176 ${GROUND_Y}V96`} strokeWidth={4} className="stroke-control" />
      <path d="M176 54l23 23-23 23-23-23z" className="fill-lamp" />
      <path
        d="M170 73a6 6 0 1 1 8.5 5.5c-1.7.8-2.5 1.7-2.5 3.5M176 87v.1"
        fill="none"
        strokeWidth={3.5}
        strokeLinecap="round"
        className="stroke-on-lamp"
      />
    </g>
  );
}

export function StreetScene({
  kind,
  className = "w-72",
}: {
  readonly kind: StreetSceneKind;
  readonly className?: string;
}) {
  const lamps = kind === "missing" ? LAMP_XS.slice(0, 1) : LAMP_XS;
  return (
    <svg aria-hidden="true" viewBox="0 0 320 160" className={`max-w-full ${className}`}>
      <defs>
        <linearGradient id="af-lamplight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-lamp-hot)" stopOpacity="0.75" />
          <stop offset="1" stopColor="var(--color-lamp)" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      {BLOCKS.map(([x, width, height]) => (
        <rect
          key={x}
          x={x}
          y={GROUND_Y - height}
          width={width}
          height={height}
          className="fill-raised"
        />
      ))}
      <rect x={0} y={GROUND_Y} width={320} height={5} rx={2} className="fill-control" />
      <rect x={0} y={GROUND_Y + 5} width={320} height={27} className="fill-raised" />
      <path
        d="M10 148H310"
        strokeWidth={3}
        strokeDasharray="18 14"
        strokeLinecap="round"
        className="stroke-muted/60"
      />
      {lamps.map((x, index) => {
        const isBroken = kind === "error" && index === 1;
        return <Lamp key={x} x={x} isLit={!isBroken} isStriking={isBroken} />;
      })}
      {kind === "empty" ? <EmptySpot /> : null}
      {kind === "missing" ? <RoadEnd /> : null}
    </svg>
  );
}
