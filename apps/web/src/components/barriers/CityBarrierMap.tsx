"use client";

import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { cityTitleTransition } from "@/components/home/fly-transition";
import { KineticTitle } from "@/components/ui/KineticTitle";
import { CITIES, type City } from "@/lib/cities";
import { CITY_BARRIERS } from "@/lib/city-barriers";
import { BarrierExplorer } from "./BarrierExplorer";
import { CityPlaces } from "./CityPlaces";

/** Where a city's barriers come from, how far they reach, and that nobody has checked them. */
const PROVENANCE: Readonly<Record<string, ReactNode>> = {
  fremont: (
    <>
      Inferred from{" "}
      <a href="https://www.openstreetmap.org/copyright" className="af-link">
        OpenStreetMap
      </a>{" "}
      tags around downtown. Tags can be wrong or out of date.
    </>
  ),
  dc: <ProjectSidewalkNote />,
  seattle: <ProjectSidewalkNote />,
};

function ProjectSidewalkNote() {
  return (
    <>
      Marked by volunteers on street photos for{" "}
      <a href="https://projectsidewalk.org" className="af-link">
        Project Sidewalk
      </a>{" "}
      (CC0). They cover a few blocks, and the photos are years old.
    </>
  );
}

/** One city's barriers on a map with the matching list. */
export function CityBarrierMap({ city }: { readonly city: City }) {
  return (
    <BarrierExplorer
      barriers={CITY_BARRIERS[city.slug] ?? []}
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
            {PROVENANCE[city.slug]} AccessForge has not checked these barriers.
          </p>
          <CitySwitch current={city.slug} />
        </>
      }
      places={<CityPlaces city={city} />}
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
