"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties } from "react";

const LAMP_COUNT = 9;

/** A street of lamps along the top of the footer. They come on one after another when reached. */
export function FooterLamps() {
  const ref = useRef<HTMLDivElement>(null);
  const isLit = useInView(ref, { once: true });
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="mx-auto flex max-w-7xl justify-between border-b-2 border-control/60 px-8 print:hidden"
    >
      {Array.from({ length: LAMP_COUNT }, (_, index) => (
        <svg
          key={index}
          viewBox="0 0 60 84"
          // Fewer lamps on narrow screens, so they never crowd.
          className={`h-20 w-14 shrink-0 ${index % 2 ? "hidden md:block" : ""}`}
        >
          {isLit ? (
            <path
              d="M33 17L8 84h50L43 17z"
              className="af-strike fill-lamp/25"
              style={{ "--i": index } as CSSProperties}
            />
          ) : null}
          <path
            d="M18 84V24a13 13 0 0 1 13-13h2"
            fill="none"
            strokeWidth={3.5}
            strokeLinecap="round"
            className="stroke-control"
          />
          <rect x={29} y={8} width={19} height={8} rx={4} className="fill-control" />
          {isLit ? (
            <rect
              x={29}
              y={8}
              width={19}
              height={8}
              rx={4}
              className="af-strike fill-lamp"
              style={{ "--i": index } as CSSProperties}
            />
          ) : null}
        </svg>
      ))}
    </div>
  );
}
