"use client";

import { useState } from "react";
import { emptyCounts, type DestinationCounts } from "./map-destinations";
import { DESTINATION_TYPES, type DestinationTypeId } from "./place-types";

/**
 * Which kinds of place a map shows, and how many of each are in view. The map fills in the counts;
 * the switches (PlaceFilters) can sit anywhere on the page.
 */
export function usePlaceTypes() {
  const [places, setPlaces] = useState<DestinationCounts>(emptyCounts);
  const [hiddenTypes, setHiddenTypes] = useState<readonly DestinationTypeId[]>([]);
  return {
    places,
    setPlaces,
    hiddenTypes,
    onToggleType: (id: DestinationTypeId) =>
      setHiddenTypes((hidden) =>
        hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id],
      ),
    onShowOnlyType: (id: DestinationTypeId) =>
      setHiddenTypes(DESTINATION_TYPES.map((type) => type.id).filter((item) => item !== id)),
    onShowAllTypes: () => setHiddenTypes([]),
  };
}

export type PlaceTypes = ReturnType<typeof usePlaceTypes>;
