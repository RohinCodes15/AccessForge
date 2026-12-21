"use client";

import { BarrierMap } from "@/components/barriers/BarrierMap";
import type { LngLat } from "@/lib/barriers";

// No reports are shown here: the live ones are all from the Fremont pilot, on /barriers.
export function CityMap({ center }: { readonly center: LngLat }) {
  return (
    <BarrierMap
      barriers={[]}
      selectedId={null}
      onSelect={() => {}}
      center={center}
      isFlyover
      isPreview
    />
  );
}
