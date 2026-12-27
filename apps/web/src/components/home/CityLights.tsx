"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Traveler } from "@/components/ui/Traveler";
import { WHEELCHAIR_PROFILE } from "@/lib/places-reconnected";

/** As long as the windows of the skyline take to come on, so they follow the traveler. */
const CROSSING = { "--travel": "3.9s", "--wait": "0.3s" } as CSSProperties;

/**
 * How the home page ends: one open route across a whole city, and the windows of `children`, the
 * skyline, come on behind the person who takes it. It plays once, when it is on screen.
 */
export function CityLights({ children }: { readonly children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const isShown = useInView(ref, { once: true, amount: 0.6 });
  return (
    <div ref={ref} aria-hidden="true" style={CROSSING} className={isShown ? "" : "af-wait"}>
      {children}
      {/* One pixel up, so no sky shows through where the skyline ends on a fraction of a pixel. */}
      <div className="relative -mt-px h-14 bg-well lg:h-20">
        <div className="af-trail absolute bottom-6 left-0 h-1.5 w-[88%] rounded-full bg-route shadow-[0_0_18px_2px_color-mix(in_srgb,var(--color-route)_55%,transparent)] lg:bottom-9" />
        <div className="af-travel absolute bottom-7 left-0 h-20 w-[88%] lg:bottom-10 lg:h-28">
          <Traveler
            profileId={WHEELCHAIR_PROFILE}
            className="absolute right-0 bottom-0 h-full w-auto translate-x-[22%]"
          />
        </div>
      </div>
    </div>
  );
}
