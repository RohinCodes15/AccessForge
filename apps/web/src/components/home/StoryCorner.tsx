import { HOMES, STREET } from "./block-story";
import { boxFaces, GROUND, project, shape, windows, type Box } from "./iso";

// The street corner itself: everything in the scroll story that never moves.

const CURB = 7;
/** How far the blocks run, past the edges of the picture. */
const EDGE = { near: -110, far: 560 } as const;
const BLOCKS: readonly Box[] = [
  { x: EDGE.near, y: EDGE.near, width: 310, depth: 282, height: CURB },
  { x: STREET.alongY.to, y: EDGE.near, width: 268, depth: 282, height: CURB },
  { x: EDGE.near, y: STREET.alongX.to, width: 310, depth: 298, height: CURB },
  { x: STREET.alongY.to, y: STREET.alongX.to, width: 268, depth: 298, height: CURB },
];
const STRIPES_ALONG_Y = [180, 196, 212, 228, 244] as const;
const STRIPES_ALONG_X = [208, 224, 240, 256, 272] as const;
const LIBRARY_BOX: Box = { x: 396, y: 44, width: 96, depth: 80, height: 50 };
const COLUMNS = [404, 420, 436, 452, 468, 484] as const;
const HOUSE: Box = { x: 88, y: 370, width: 58, depth: 60, height: 32 };
const TREES = [
  [330, 306],
  [392, 300],
  [336, 372],
  [452, 312],
  [404, 366],
] as const;

export function StoryCorner() {
  return (
    <>
      <rect x={-520} y={-220} width={1160} height={760} className="fill-abyss" />
      {BLOCKS.map((block) => (
        <Solid key={`${block.x},${block.y}`} box={block} base={-CURB} tone="curb" />
      ))}
      <g transform={GROUND}>
        <g transform={`translate(${CURB / 0.88} ${CURB / 0.88})`} className="fill-ink/25">
          {STRIPES_ALONG_Y.map((y) => (
            <rect key={y} x={160} y={y} width={36} height={8} />
          ))}
          {STRIPES_ALONG_X.map((x) => (
            <rect key={x} x={x} y={132} width={8} height={36} />
          ))}
        </g>
        <rect x={312} y={282} width={240} height={240} rx={14} className="fill-success-soft" />
      </g>
      {HOMES.map((home) => (
        <g key={`${home.x},${home.y}`}>
          <Solid box={home} tone="home" />
          <path d={windows(home).join("")} className="fill-abyss/75" />
        </g>
      ))}
      <Library />
      <House />
      {TREES.map(([x, y]) => (
        <Tree key={`${x},${y}`} at={project(x, y)} />
      ))}
      <NameTag x={-246} y={186}>
        Home
      </NameTag>
      <NameTag x={296} y={152}>
        Library
      </NameTag>
    </>
  );
}

const TONES = {
  curb: ["fill-surface", "fill-line", "fill-control/60"],
  home: ["fill-line", "fill-raised", "fill-[#0f3140]"],
  landmark: ["fill-ink", "fill-[#b9cdd0]", "fill-[#8fabb1]"],
} as const;

/** A box as its roof and its two near walls. */
export function Solid({
  box,
  base,
  tone,
}: {
  readonly box: Box;
  readonly base?: number;
  readonly tone: keyof typeof TONES;
}) {
  const { roof, left, right } = boxFaces(box, base);
  const [roofClass, leftClass, rightClass] = TONES[tone];
  return (
    <>
      <path d={left} className={leftClass} />
      <path d={right} className={rightClass} />
      <path d={roof} className={roofClass} />
    </>
  );
}

function NameTag({
  x,
  y,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly children: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x={-37}
        y={-19}
        width={74}
        height={27}
        rx={13.5}
        className="fill-raised stroke-control"
      />
      <text textAnchor="middle" className="fill-ink font-display text-[0.9375rem] font-bold">
        {children}
      </text>
    </g>
  );
}

function Library() {
  const { x, y, width, depth } = LIBRARY_BOX;
  const near = y + depth;
  const front = near + 10;
  const right = x + width;
  return (
    <>
      <Solid
        box={{ x: x - 4, y, width: width + 8, depth: depth + 14, height: 5 }}
        tone="landmark"
      />
      <Solid box={LIBRARY_BOX} tone="landmark" />
      <path
        d={shape([x + 8, near, 5], [right - 8, near, 5], [right - 8, near, 42], [x + 8, near, 42])}
        className="fill-raised"
      />
      {COLUMNS.map((at) => (
        <path
          key={at}
          d={shape(
            [at - 3, front, 5],
            [at + 3, front, 5],
            [at + 3, front, 44],
            [at - 3, front, 44],
          )}
          className="fill-ink"
        />
      ))}
      <path
        d={shape([x - 4, front, 44], [right + 4, front, 44], [(x + right) / 2, front, 76])}
        className="fill-ink"
      />
      <path
        d={shape(
          [right + 4, front, 44],
          [right + 4, y, 44],
          [(x + right) / 2, y, 76],
          [(x + right) / 2, front, 76],
        )}
        className="fill-[#8fabb1]"
      />
    </>
  );
}

function House() {
  const { x, y, width, depth, height } = HOUSE;
  const [right, near, middle] = [x + width, y + depth, y + depth / 2];
  const ridge = height + 26;
  return (
    <>
      <Solid box={HOUSE} tone="home" />
      <path
        d={shape([right, y, height], [right, near, height], [right, middle, ridge])}
        className="fill-raised"
      />
      <path
        d={shape(
          [x, near, height],
          [right, near, height],
          [right, middle, ridge],
          [x, middle, ridge],
        )}
        className="fill-control/70"
      />
      {/* The door is open and the light is on: this is where the trip starts. */}
      <path
        d={shape(
          [right, middle - 7, 0],
          [right, middle + 7, 0],
          [right, middle + 7, 22],
          [right, middle - 7, 22],
        )}
        className="fill-lamp-hot"
      />
    </>
  );
}

export function Tree({ at: [x, y] }: { readonly at: readonly [number, number] }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse rx={15} ry={7} className="fill-abyss/50" />
      <path d="M0 0v-16" className="stroke-control" strokeWidth={3} />
      <circle cy={-27} r={15} className="fill-leaf" />
      <circle cx={-4} cy={-31} r={9} className="fill-leaf-lit" />
    </g>
  );
}
