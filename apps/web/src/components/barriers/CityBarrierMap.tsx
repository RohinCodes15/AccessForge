"use client";

import Link from "next/link";
import { useMemo, ViewTransition, type ReactNode } from "react";
import { cityTitleTransition } from "@/components/home/fly-transition";
import { KineticTitle } from "@/components/ui/KineticTitle";
import { CITIES, type City } from "@/lib/cities";
import { toBarriers, type CityRow } from "@/lib/city-barriers";
import { BarrierExplorer } from "./BarrierExplorer";
import { CityPlaces } from "./CityPlaces";

/** Where a city's barriers come from, how far they reach, and that nobody has checked them. */
const PROVENANCE: Readonly<Record<City["source"], ReactNode>> = {
  open_map_data: (
    <>
      Inferred from{" "}
      <a href="https://www.openstreetmap.org/copyright" className="af-link">
        OpenStreetMap
      </a>{" "}
      tags around downtown. Tags can be wrong or out of date.
    </>
  ),
  project_sidewalk: (
    <>
      Marked by volunteers on street photos for{" "}
      <a href="https://projectsidewalk.org" className="af-link">
        Project Sidewalk
      </a>{" "}
      (CC0). They cover only part of the city, and the photos can be years old.
    </>
  ),
};

/** One city's barriers on a map with the matching list. */
export function CityBarrierMap({
  city,
  rows,
}: {
  readonly city: City;
  readonly rows: readonly CityRow[];
}) {
  const barriers = useMemo(() => toBarriers(city, rows), [city, rows]);
  return (
    <BarrierExplorer
      barriers={barriers}
      noun="imported barriers."
      center={city.center}
      header={
        <>
          <ViewTransition name={cityTitleTransition(city.slug)} share="af-morph" default="none">
            <h1 className="af-stage-title">
              <KineticTitle text={city.name} />
            </h1>
          </ViewTransition>
          <p className="mt-2 text-caption text-muted">
            {PROVENANCE[city.source]} AccessForge has not checked these barriers.
          </p>
          <CitySwitch current={city.slug} />
        </>
      }
      places={city.places.length ? <CityPlaces city={city} /> : null}
    />
  );
}

function CitySwitch({ current }: { readonly current: string }) {
  return (
    <nav aria-label="Choose a city" className="mt-3">
      <ul className="flex flex-wrap gap-1.5">
        {CITIES.map((item) => (
          <li key={item.slug}>
            <Link
              href={`/city/${item.slug}`}
              aria-current={item.slug === current ? "page" : undefined}
              className="af-chip min-h-10 px-3 text-caption"
            >
              {item.slug === current ? (
                <ViewTransition name="city-pill" share="af-morph" default="none">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-full bg-lamp"
                  />
                </ViewTransition>
              ) : null}
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
