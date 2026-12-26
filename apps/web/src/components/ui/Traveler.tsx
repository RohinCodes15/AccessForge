// The people whose trips the site draws, seen from the side and facing right. The origin is on the
// ground under them; one unit is about a centimeter.

const WHEEL_RADIUS = 22;

/** A person in a wheelchair, without the parts that can move by themselves. */
export function RiderBody() {
  return (
    <>
      <ellipse cx={14} cy={1} rx={34} ry={4} className="fill-abyss/60" />
      {/* The person, seated. */}
      <path
        d="M-8 -42L-5 -80Q-4 -90 6 -88Q15 -86 14 -74L12 -52H32L42 -18"
        className="fill-none stroke-ink"
        strokeWidth={13}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M40 -14h14" className="stroke-lamp" strokeWidth={8} strokeLinecap="round" />
      <Head />
      {/* The chair. */}
      <path
        d="M-19 -78l5 40h42l14 28h12"
        className="fill-none stroke-lamp"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={WHEEL_RADIUS + 14}
        cy={-7}
        r={7}
        className="fill-canvas stroke-ink"
        strokeWidth={3}
      />
    </>
  );
}

function Head() {
  return (
    <>
      <circle cx={8} cy={-106} r={12.5} className="fill-[#c08a6a]" />
      <path d="M-5 -104a13 13 0 0 1 25 -8q-9 1 -13 -1q-3 8 -12 9z" className="fill-on-lamp" />
    </>
  );
}

/** The whole frame, for pictures rendered to fit it by scripts/render-pictures.mjs. */
const FRAME = { x: -30, y: -124, width: 96, height: 130 } as const;
/** The near wheel is a picture of its own, so that it can turn. */
const WHEEL = { x: -6, y: -23.5, size: 52 } as const;
const picture = (name: string) => `/pictures/${name}.webp`;

function Rider() {
  return (
    <>
      <ellipse cx={14} cy={1} rx={34} ry={4} className="fill-abyss/60" />
      <image href={picture("rider-body")} {...FRAME} />
      <g transform={`translate(${WHEEL.x} ${WHEEL.y})`}>
        <image
          href={picture("rider-wheel")}
          x={-WHEEL.size / 2}
          y={-WHEEL.size / 2}
          width={WHEEL.size}
          height={WHEEL.size}
          className="af-wheel"
        />
      </g>
    </>
  );
}

function Walker({ hasCane }: { readonly hasCane: boolean }) {
  return (
    <>
      <ellipse cx={6} cy={1} rx={24} ry={4} className="fill-abyss/60" />
      <image href={picture("walker-leg-back")} {...FRAME} className="af-stride" />
      <image href={picture("walker-leg-front")} {...FRAME} className="af-stride-back" />
      <image href={picture(hasCane ? "walker-cane" : "walker-body")} {...FRAME} />
    </>
  );
}

/** Someone with this mobility profile. Their wheel turns or legs swing while `--travel` lasts. */
export function Traveler({
  profileId,
  className = "",
}: {
  readonly profileId: string;
  readonly className?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="-30 -124 96 130" className={`overflow-visible ${className}`}>
      {profileId === "wheelchair" ? <Rider /> : <Walker hasCane={profileId === "low_vision"} />}
    </svg>
  );
}
