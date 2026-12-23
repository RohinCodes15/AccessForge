"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { StatePanel } from "@/components/ui/StatePanel";
import { toBarriers } from "@/lib/city-barriers";
import { fetchCityEstimate, type CityEstimate, type EstimateResult } from "@/lib/city-estimate";
import { BarrierExplorer } from "./BarrierExplorer";

/** A city that is not on the site yet: barriers read from OpenStreetMap when someone asks. */
export function EstimatedCity() {
  const city = useSearchParams().get("city")?.trim() ?? "";
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; result: EstimateResult } | null>(null);
  const key = `${attempt} ${city}`;

  useEffect(() => {
    if (!city) return;
    const controller = new AbortController();
    fetchCityEstimate(city, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLoaded({ key, result });
    });
    return () => controller.abort();
  }, [city, key]);

  const home = (
    <Link href="/" className="af-button-secondary">
      Search again
    </Link>
  );
  // An answer to an earlier search is never shown under a newer one.
  const result = loaded?.key === key ? loaded.result : null;
  // Each new state replaces what had focus, such as the Retry button, so the panel takes it.
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => panelRef.current?.focus({ preventScroll: true }), [result, attempt]);
  if (result?.ok && result.estimate.center) return <EstimateMap estimate={result.estimate} />;
  return (
    <div ref={panelRef} tabIndex={-1} className="af-page pt-28 pb-16 outline-none">
      {!city ? (
        <StatePanel kind="empty" headingLevel="h1" title="No city was named." action={home} />
      ) : !result ? (
        <div role="status">
          <StatePanel kind="empty" headingLevel="h1" title={`Estimating barriers in ${city}…`}>
            Reading OpenStreetMap. This can take up to 30 seconds.
          </StatePanel>
        </div>
      ) : result.ok ? (
        <StatePanel
          kind="empty"
          headingLevel="h1"
          title={`No tagged barriers near the center of ${result.estimate.name}.`}
          action={home}
        >
          That does not mean there are none: mappers may not have recorded them.
        </StatePanel>
      ) : (
        <StatePanel
          kind="error"
          headingLevel="h1"
          title={result.message}
          onRetry={() => setAttempt((count) => count + 1)}
          action={home}
        />
      )}
    </div>
  );
}

function EstimateMap({ estimate }: { readonly estimate: CityEstimate }) {
  const { name, rows, center } = estimate;
  const barriers = useMemo(() => toBarriers({ slug: "estimate", name }, rows), [name, rows]);
  // The answer replaces what was on screen, so focus moves to its name and it is read out.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);
  return (
    <BarrierExplorer
      barriers={barriers}
      noun="estimated barriers."
      center={center}
      header={
        <>
          <h1 ref={headingRef} tabIndex={-1} className="af-stage-title">
            {name}
          </h1>
          <p className="mt-2">
            <Badge label="Estimate" tone="modeled" />
          </p>
          <p className="mt-2 text-caption text-muted">
            Estimated from{" "}
            <a href="https://www.openstreetmap.org/copyright" className="af-link">
              OpenStreetMap
            </a>{" "}
            tags within a 2 km square of the city center. Tags can be wrong, missing or out of date.
            AccessForge has not checked these barriers.
          </p>
          <p className="mt-2 text-caption">
            <Link href="/" className="af-link">
              Search another city
            </Link>
          </p>
        </>
      }
    />
  );
}
