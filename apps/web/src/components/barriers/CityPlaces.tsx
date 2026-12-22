import { IconTile } from "@/components/ui/Icon";
import type { City } from "@/lib/cities";
import { PLACE_DRAWINGS } from "@/lib/drawings";
import { PLACE_TONES } from "@/lib/tones";
import type { DestinationTypeId } from "./place-types";

const CATEGORIES: Readonly<
  Record<string, { readonly label: string; readonly type: DestinationTypeId }>
> = {
  healthcare: { label: "Healthcare", type: "health" },
  education: { label: "Education", type: "education" },
  civic: { label: "Public service", type: "community" },
  hospital: { label: "Hospital", type: "health" },
  transit_station: { label: "Transit station", type: "transit" },
  library: { label: "Library", type: "community" },
  school: { label: "School", type: "education" },
};

/** Four public places people travel to in one city, with their own websites. */
export function CityPlaces({ city }: { readonly city: City }) {
  return (
    <section aria-labelledby="city-places" className="af-divider mt-6 border-t pt-6">
      <h3 id="city-places" className="af-h3">
        Places in {city.name}
      </h3>
      <p className="mt-1 text-small text-muted">
        AccessForge has not checked how accessible they are.
      </p>
      <ul className="mt-4 space-y-4">
        {city.places.map((place) => {
          const category = CATEGORIES[place.category];
          return (
            <li key={place.name} className="flex gap-3.5">
              {category ? (
                <IconTile
                  drawing={PLACE_DRAWINGS[category.type]}
                  tone={PLACE_TONES[category.type]}
                />
              ) : null}
              <div className="min-w-0 text-small">
                <a href={place.official_site} className="af-link">
                  {place.name}
                </a>
                <p className="mt-0.5 text-muted">
                  {[category?.label, place.address].filter(Boolean).join(", ")}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
