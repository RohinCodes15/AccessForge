import { m, useTransform, type MotionValue } from "motion/react";
import { LEVEL, RAMP_LENGTH, STREETS, WORLD } from "./street-ride";

// What stands along the playable street. Each light comes on as the rider reaches it.

const { sidewalk, road } = LEVEL;
/** On a wide, short panel the street goes on past the clinic, up to the panel's edge. */
const STREET_END = WORLD.width + 1200;
/** The sidewalk, block by block: where it is flat, and where each end meets the street. */
const BLOCKS = [
  { from: -40, to: STREETS[0].from },
  { from: STREETS[0].to, to: STREETS[1].from },
  { from: STREETS[1].to, to: STREET_END },
] as const;
const LAMPS = [356, 700, 846, 1158, 1424] as const;
const TREES = [54, 408, 1440] as const;
const SHOPS = [
  { x: 676, width: 78, height: 104, awning: "fill-source-field/70" },
  { x: 754, width: 92, height: 148, awning: "fill-source-osm/60" },
] as const;
const CLINIC = { x: 1186, width: 216, height: 158 } as const;

/** How lit a thing at `at` is once the rider is at x. */
function useLit(x: MotionValue<number>, at: number) {
  const REACH = 60;
  return useTransform(x, [at - REACH, at], [0, 1]);
}

export function StreetScenery({ x }: { readonly x: MotionValue<number> }) {
  return (
    <>
      <Home />
      {SHOPS.map((shop) => (
        <Shop key={shop.x} {...shop} rider={x} />
      ))}
      <Clinic rider={x} />
      {TREES.map((at) => (
        <Tree key={at} x={at} />
      ))}
      <Ground />
      {LAMPS.map((at) => (
        <Lamp key={at} at={at} rider={x} />
      ))}
      <linearGradient id="ride-cone" x1={0} x2={0} y1={0} y2={1}>
        <stop offset="0" stopColor="var(--color-lamp-hot)" stopOpacity={0.55} />
        <stop offset="1" stopColor="var(--color-lamp)" stopOpacity={0.04} />
      </linearGradient>
    </>
  );
}

function Ground() {
  return (
    <>
      <rect x={-40} y={road} width={STREET_END + 40} height={100} className="fill-abyss" />
      {BLOCKS.map(({ from, to }, index) => {
        const start = index === 0 ? from : from + RAMP_LENGTH;
        const end = index === BLOCKS.length - 1 ? to : to - RAMP_LENGTH;
        return (
          <g key={from}>
            <path
              d={`M${from} ${road}L${start} ${sidewalk}H${end}L${to} ${road}z`}
              className="fill-control"
            />
            <path d={`M${start} ${sidewalk}H${end}v5H${start}z`} className="fill-muted" />
          </g>
        );
      })}
      {STREETS.map(({ from, to }) =>
        [0, 1, 2, 3].map((bar) => (
          <path
            key={`${from}-${bar}`}
            d={`M${from + 10 + (bar * (to - from)) / 4} ${road + 3}h16l-5 15h-19z`}
            className="fill-ink/70"
          />
        )),
      )}
      <path
        d={`M-40 ${road + 52}H${STREET_END}`}
        className="stroke-ink/25"
        strokeWidth={4}
        strokeDasharray="46 38"
      />
    </>
  );
}

function Home() {
  return (
    <g>
      <path d="M96 300v-96h150v96z" className="fill-raised" />
      <path d="M82 206L171 138L260 206z" className="fill-line" />
      <path d="M212 158v-26h16v38z" className="fill-line" />
      <path d="M116 226h40v34h-40z" className="fill-lamp-hot/80" />
      <path d="M136 226v34M116 243h40" className="stroke-raised" strokeWidth={3} />
      <path d="M192 300v-58h34v58z" className="fill-lamp-hot" />
      <circle cx={219} cy={272} r={2.5} className="fill-on-lamp" />
    </g>
  );
}

function Shop({
  x,
  width,
  height,
  awning,
  rider,
}: (typeof SHOPS)[number] & { readonly rider: MotionValue<number> }) {
  const opacity = useLit(rider, x + width / 2);
  const top = sidewalk - height;
  const upper = Array.from(
    { length: Math.floor((height - 74) / 32) },
    (_, row) => top + 14 + row * 32,
  );
  const panes = [x + 12, x + width - 30];
  const front = `M${x + 8} ${sidewalk}v-44h${width - 16}v44z`;
  const windows = upper.flatMap((y) => panes.map((left) => `M${left} ${y}h18v20h-18z`)).join("");
  return (
    <g>
      <path d={`M${x} ${sidewalk}v${-height}h${width}v${height}z`} className="fill-surface" />
      <path d={`M${x - 3} ${top}h${width + 6}v7h${-width - 6}z`} className="fill-line" />
      <path d={front + windows} className="fill-abyss/70" />
      <m.path d={front + windows} className="fill-lamp-hot/85" style={{ opacity }} />
      <path d={`M${x + width / 2 - 1.5} ${sidewalk}v-44h3v44z`} className="fill-surface" />
      <path d={`M${x + 4} ${sidewalk - 58}h${width - 8}l7 20h${-width - 6}z`} className={awning} />
    </g>
  );
}

function Clinic({ rider }: { readonly rider: MotionValue<number> }) {
  const { x, width, height } = CLINIC;
  const opacity = useLit(rider, x + 40);
  const top = sidewalk - height;
  const windows = [0, 1, 3, 4]
    .flatMap((column) => [0, 1, 2].map((row) => [x + 16 + column * 39, top + 22 + row * 42]))
    .map(([left, y]) => `M${left} ${y}h28v24h-28z`)
    .join("");
  const doors = `M${x + 78} ${sidewalk}v-52h60v52z`;
  return (
    <g>
      <path d={`M${x} ${sidewalk}v${-height}h${width}v${height}z`} className="fill-raised" />
      <path d={`M${x - 5} ${top - 8}h${width + 10}v12h${-width - 10}z`} className="fill-line" />
      <path d={windows + doors} className="fill-abyss/75" />
      <m.path d={windows + doors} className="fill-lamp-hot" style={{ opacity }} />
      <path d={`M${x + 106} ${sidewalk}v-52h4v52z`} className="fill-raised" />
      <path d={`M${x + 64} ${sidewalk - 60}h88v9h-88z`} className="fill-ink" />
      <circle cx={x + 108} cy={top + 46} r={26} className="fill-ink" />
      <path
        d={`M${x + 103} ${top + 30}h10v11h11v10h-11v11h-10v-11h-11v-10h11z`}
        className="fill-canvas"
      />
    </g>
  );
}

function Tree({ x }: { readonly x: number }) {
  return (
    <g transform={`translate(${x} ${sidewalk})`}>
      <path d="M0 0v-52" className="stroke-line" strokeWidth={6} />
      <circle cy={-80} r={33} className="fill-leaf" />
      <circle cx={-9} cy={-88} r={21} className="fill-leaf-lit" />
    </g>
  );
}

function Lamp({ at, rider }: { readonly at: number; readonly rider: MotionValue<number> }) {
  const opacity = useLit(rider, at);
  return (
    <g transform={`translate(${at} ${sidewalk})`}>
      <m.g style={{ opacity }}>
        <path d="M14 -146L-46 0H92L32 -146z" fill="url(#ride-cone)" />
      </m.g>
      <path
        d="M0 0v-136a16 16 0 0 1 16 -16"
        className="fill-none stroke-control"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <rect x={10} y={-157} width={28} height={10} rx={5} className="fill-control" />
      <m.rect
        x={10}
        y={-157}
        width={28}
        height={10}
        rx={5}
        className="fill-lamp"
        style={{ opacity }}
      />
    </g>
  );
}
