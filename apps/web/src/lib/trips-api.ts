import { PLACE_DRAWINGS, type Drawing } from "./drawings";

// The trip service (/api/trips): public trips between two mapped landmarks, and what is known
// about each.

export type Purpose =
  "essential_services" | "public_transit" | "education" | "recreation" | "community_access";
export type EvidenceKind =
  "field_obstructed" | "field_clear" | "city_repair_record" | "report_linked";
export type Landmark = { readonly key: string; readonly name: string };
export type Trip = {
  readonly id: string;
  readonly start_name: string;
  readonly end_name: string;
  readonly purpose: Purpose;
  readonly field_nominated: boolean;
  readonly supports: number;
};
export type Catalog = { readonly landmarks: readonly Landmark[]; readonly trips: readonly Trip[] };
export type Evidence = {
  readonly kind: EvidenceKind;
  readonly observed_on: string;
  readonly reference: string | null;
  readonly recorded_at: string;
  readonly report_id?: string | null;
};
export type Crossing = {
  readonly node_id: string;
  readonly barrier_ids: readonly string[];
  readonly alone_reachable: boolean;
  readonly location: string;
};
export type TripAnalysis = {
  readonly baseline_reachable: boolean;
  readonly combined_reachable: boolean;
  readonly length_m: number | null;
  readonly edge_ids: readonly string[];
  readonly crossings: readonly Crossing[];
  readonly coverage_gap_edge_ids: readonly string[];
  readonly attribution: readonly string[];
  readonly coverage_note: string;
};
export type TripDetail = Trip & {
  readonly created_at: string;
  readonly events: readonly Evidence[];
  readonly analysis: TripAnalysis | null;
};
export type PageMeta = { readonly page: number; readonly limit: number; readonly total: number };

type PurposeDisplay = {
  readonly label: string;
  readonly drawing: Drawing;
  /** Text colour class for its icon. */
  readonly tone: string;
};
export const PURPOSES: Record<Purpose, PurposeDisplay> = {
  essential_services: {
    label: "Reach essential services",
    drawing: PLACE_DRAWINGS.health,
    tone: "text-place-health",
  },
  public_transit: {
    label: "Connect to public transit",
    drawing: PLACE_DRAWINGS.transit,
    tone: "text-place-transit",
  },
  education: {
    label: "Reach a school or library",
    drawing: PLACE_DRAWINGS.education,
    tone: "text-place-education",
  },
  recreation: {
    label: "Visit a park or recreation center",
    drawing: PLACE_DRAWINGS.park,
    tone: "text-success",
  },
  community_access: {
    label: "Take part in community activities",
    drawing: PLACE_DRAWINGS.community,
    tone: "text-place-community",
  },
};
export const EVIDENCE_KINDS: Record<EvidenceKind, string> = {
  field_obstructed: "Field visit: obstruction observed",
  field_clear: "Field visit: crossing observed clear",
  city_repair_record: "City repair record",
  report_linked: "Linked barrier report",
};

export const tripLink = (id: string) => `/trips?trip=${encodeURIComponent(id)}`;
export const tripLabel = (trip: Pick<Trip, "start_name" | "end_name">) =>
  `${trip.start_name} to ${trip.end_name}`;

const TIMEOUT_MS = 15000;

function failure(status: number, path: string): string {
  if (status === 401 || status === 403)
    return "This request is not authorized. Reload the page and try again.";
  // Only "/{id}" lookups can miss a record; a 404 on the catalog means the service is absent.
  if (status === 404)
    return path.startsWith("/")
      ? "This trip or linked record could not be found."
      : "The trip service is not available right now. Please try again later.";
  if (status === 422)
    return "These landmarks or this purpose are no longer available. Reload to see current choices.";
  if (status === 429) return "Too many requests. Please wait before trying again.";
  return "The trip service could not complete the request.";
}

export async function tripRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; meta: PageMeta }> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`/api/trips${path}`, {
      ...options,
      cache: "no-store",
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch {
    throw new Error("Cannot reach the trip service. Please try again.");
  }
  if (!response.ok) throw new Error(failure(response.status, path));
  const result = await response.json().catch(() => null);
  if (!result || typeof result !== "object" || !result.data)
    throw new Error("The trip service returned an unreadable response.");
  return result;
}

export const nominateTrip = (trip: {
  readonly start_key: string;
  readonly end_key: string;
  readonly purpose: Purpose;
}) =>
  tripRequest<{ id: string }>("", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...trip, source: "online" }),
  });
