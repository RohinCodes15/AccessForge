"use client";

import Link from "next/link";
import { Notice } from "@/components/ui/Notice";
import type { LngLat } from "@/lib/barriers";
import { CITY_BARRIERS } from "@/lib/city-barriers";
import { BarrierExplorer } from "./BarrierExplorer";
import { BarrierMap } from "./BarrierMap";

/** One city's barriers on a map with the matching list, or the bare map when it has none. */
export function CityBarrierMap({
  slug,
  center,
}: {
  readonly slug: string;
  readonly center: LngLat;
}) {
  const barriers = CITY_BARRIERS[slug];
  if (!barriers) {
    return (
      <div className="space-y-4">
        <Notice label="About barriers in this city">
          No imported barrier data for this city yet. Community reports are on the{" "}
          <Link href="/barriers" className="af-link">
            Barriers page
          </Link>
          .
        </Notice>
        <BarrierMap
          barriers={[]}
          selectedId={null}
          onSelect={() => {}}
          center={center}
          isFlyover
          isPreview
        />
      </div>
    );
  }
  return (
    <BarrierExplorer
      barriers={barriers}
      noun="imported barriers."
      center={center}
      header={
        <Notice label="About these barriers">
          Labels from{" "}
          <a href="https://projectsidewalk.org" className="af-link">
            Project Sidewalk
          </a>{" "}
          (CC0), placed by volunteers looking at street photos. They cover a few blocks, not the
          whole city. The photos are years old, and AccessForge has not checked these barriers.
        </Notice>
      }
    />
  );
}
