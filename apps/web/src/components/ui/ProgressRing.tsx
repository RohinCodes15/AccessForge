import type { ReactNode } from "react";

const CENTER = 24;
const RADIUS = 20;
const GAP_DEG = 9;
const FULL_TURN_DEG = 360;
const TOP_DEG = -90;
const STAGGER_MS = 45;

function point(angleDeg: number): string {
  const angle = (angleDeg * Math.PI) / 180;
  return `${(CENTER + RADIUS * Math.cos(angle)).toFixed(2)} ${(CENTER + RADIUS * Math.sin(angle)).toFixed(2)}`;
}

/** The arc of one step out of `total`, clockwise from the top. */
export function stepArc(index: number, total: number): string {
  const sweep = FULL_TURN_DEG / total;
  // A ring of one step still needs an opening: an arc cannot end where it starts.
  const gap = Math.min(GAP_DEG, sweep / 2);
  const start = TOP_DEG + index * sweep + gap / 2;
  const end = start + sweep - gap;
  return `M${point(start)}A${RADIUS} ${RADIUS} 0 ${sweep - gap > FULL_TURN_DEG / 2 ? 1 : 0} 1 ${point(end)}`;
}

/** Progress as a ring of lamps, one per step, that light up one after another. */
export function ProgressRing({
  done,
  total,
  label,
  className = "size-14",
  children,
}: {
  readonly done: number;
  readonly total: number;
  readonly label: string;
  readonly className?: string;
  readonly children?: ReactNode;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className={`relative inline-grid shrink-0 place-items-center ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        fill="none"
        strokeWidth={4.5}
        strokeLinecap="round"
        className="absolute inset-0 size-full"
      >
        {Array.from({ length: total }, (_, index) => {
          const arc = stepArc(index, total);
          return (
            <g key={index}>
              <path d={arc} className="stroke-ink/20" />
              <path
                d={arc}
                className="stroke-accent transition-opacity duration-300"
                style={{
                  opacity: index < done ? 1 : 0,
                  transitionDelay: `${index * STAGGER_MS}ms`,
                }}
              />
            </g>
          );
        })}
      </svg>
      <span aria-hidden="true" className="af-display relative text-small leading-none">
        {children}
      </span>
    </span>
  );
}
