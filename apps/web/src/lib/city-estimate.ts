import type { LngLat } from "./barriers";
import type { CityRow } from "./city-barriers";

// Mirrors FastAPI's CityBarriers from GET /cities/estimate (services/api/accessforge_api/barriers.py).
type EstimateBody = {
  readonly city_name: string;
  readonly barriers: readonly {
    readonly id: string;
    readonly barrier_type: string;
    readonly lat: number;
    readonly lon: number;
    readonly reasons: readonly string[];
  }[];
};

export type CityEstimate = {
  /** "Boise, Idaho" */
  readonly name: string;
  readonly rows: readonly CityRow[];
  /** The middle of the barriers; missing when there are none. */
  readonly center?: LngLat;
};

export type EstimateResult =
  | { readonly ok: true; readonly estimate: CityEstimate }
  | { readonly ok: false; readonly message: string };

/** The most the API sends at once. */
const LIMIT = 5000;
const MESSAGES: Readonly<Record<number, string>> = {
  404: "No US city by that name was found. Try adding the state, such as “Portland, Maine”.",
  429: "Another city is being looked up. Wait a few seconds, then try again.",
};
const UNAVAILABLE = "OpenStreetMap could not be reached. Try again in a minute.";

/** "Boise, Ada County, Idaho, United States" reads as "Boise, Idaho". */
function shortName(displayName: string): string {
  // Some small towns carry a ZIP code, which is not the state.
  const parts = displayName.split(", ").filter((part) => !/^\d[\d-]*$/.test(part));
  return parts.length > 2 ? `${parts[0]}, ${parts.at(-2)}` : parts[0]!;
}

function toEstimate({ city_name, barriers }: EstimateBody, retrieved: string): CityEstimate {
  const mean = (pick: (barrier: EstimateBody["barriers"][number]) => number) =>
    barriers.reduce((sum, barrier) => sum + pick(barrier), 0) / barriers.length;
  return {
    name: shortName(city_name),
    rows: barriers.map(({ id, barrier_type, lat, lon, reasons }) => ({
      ref: id,
      type: barrier_type,
      reasons,
      lng: lon,
      lat,
      street: null,
      retrieved,
    })),
    center: barriers.length
      ? { lng: mean(({ lon }) => lon), lat: mean(({ lat }) => lat) }
      : undefined,
  };
}

export async function fetchCityEstimate(
  city: string,
  signal: AbortSignal,
): Promise<EstimateResult> {
  try {
    const query = new URLSearchParams({ city, limit: String(LIMIT) });
    const response = await fetch(`/api/cities/estimate?${query}`, { signal });
    if (!response.ok) return { ok: false, message: MESSAGES[response.status] ?? UNAVAILABLE };
    const { data } = (await response.json()) as { data: EstimateBody };
    return { ok: true, estimate: toEstimate(data, new Date().toISOString()) };
  } catch {
    return { ok: false, message: UNAVAILABLE };
  }
}
