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

function Rider() {
  return (
    <>
      <RiderBody />
      <g transform={`translate(0 ${-WHEEL_RADIUS})`}>
        <circle r={WHEEL_RADIUS} className="fill-canvas/60 stroke-ink" strokeWidth={4} />
        <path
          d="M-20 0h40M0 -20v40M-14 -14l28 28M14 -14l-28 28"
          strokeWidth={1.6}
          className="af-wheel stroke-muted"
        />
        <circle r={3.5} className="fill-ink" />
      </g>
      <path
        d="M4 -78L2 -54L14 -36"
        className="fill-none stroke-muted"
        strokeWidth={9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

function Walker({ hasCane }: { readonly hasCane: boolean }) {
  return (
    <>
      <ellipse cx={6} cy={1} rx={24} ry={4} className="fill-abyss/60" />
      <g className="fill-none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 -50L-7 -27L-15 -4" className="af-stride stroke-muted" strokeWidth={11} />
        <path d="M5 -50L15 -28L13 -4" className="af-stride-back stroke-ink" strokeWidth={11} />
        <path d="M5 -82V-52" className="stroke-lamp" strokeWidth={18} />
        <path d="M5 -82L15 -64L28 -58" className="stroke-ink" strokeWidth={8} />
        {hasCane ? (
          <>
            <path d="M28 -58L56 -4" className="stroke-ink" strokeWidth={3.5} />
            <path d="M50 -15L56 -4" className="stroke-blocked" strokeWidth={4.5} />
          </>
        ) : null}
      </g>
      <Head />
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
