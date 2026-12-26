"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties } from "react";

const LAMP_COUNT = 9;

/** A street of lamps along the top of the footer. They come on one after another when reached. */
export function FooterLamps() {
  const ref = useRef<HTMLDivElement>(null);
  const isLit = useInView(ref, { once: true });
  return (
    <div ref={ref} aria-hidden="true" className="af-night pt-8 print:hidden">
      <div className="mx-auto flex max-w-7xl justify-between px-8">
        {Array.from({ length: LAMP_COUNT }, (_, index) => (
          <svg
            key={index}
            viewBox="0 0 50 70"
            // Fewer lamps on narrow screens, so they never crowd.
            className={`w-12 shrink-0 md:w-16 lg:w-24 xl:w-28 ${index % 2 ? "hidden md:block" : ""}`}
          >
            <image href="/pictures/lamp-off.webp" width={50} height={70} />
            {isLit ? (
              <image
                href="/pictures/lamp-on.webp"
                width={50}
                height={70}
                className="af-strike"
                style={{ "--i": index } as CSSProperties}
              />
            ) : null}
          </svg>
        ))}
      </div>
    </div>
  );
}
