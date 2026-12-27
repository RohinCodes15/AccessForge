import type { LngLat } from "./barriers";
import { CITIES } from "./cities";
import { PILOT_DATASET, defaultBudget, type CityDataset } from "./planning-api";
import {
  STATUS_WORDS,
  distanceText,
  profileLabel,
  wholeMeters,
  type RouteBarrier,
  type RouteStatus,
  type StreetRouteAnalysis,
} from "./routing-api";

export type AskProfile = "wheelchair" | "low_vision" | "pedestrian";

export type ParsedRouteQuestion = {
  readonly raw: string;
  readonly originText: string;
  readonly destinationText: string;
  readonly profile: AskProfile;
  readonly profileInferred: boolean;
};

export type AskPlace = {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly citySlug: string;
  readonly cityName: string;
  readonly category: string;
  readonly location: LngLat;
};

export type ResolvedQuestion =
  | {
      readonly ok: true;
      readonly parsed: ParsedRouteQuestion;
      readonly citySlug: string;
      readonly cityName: string;
      readonly dataset: CityDataset;
      readonly budget: number;
      readonly origin: AskPlace;
      readonly destination: AskPlace;
    }
  | {
      readonly ok: false;
      readonly reason:
        | "empty"
        | "unparseable"
        | "origin_not_found"
        | "destination_not_found"
        | "different_cities"
        | "same_place";
      readonly message: string;
      readonly parsed?: ParsedRouteQuestion;
      readonly origin?: AskPlace;
      readonly destination?: AskPlace;
    };

export type AskRouteBarrier = RouteBarrier & {
  readonly role: "on_route" | "avoided";
};

export type AskRouteAnswer = {
  readonly resolved: Extract<ResolvedQuestion, { readonly ok: true }>;
  readonly status: RouteStatus;
  readonly statusLabel: string;
  readonly headline: string;
  readonly summary: string;
  readonly afterRepairsSummary: string;
  readonly distanceM: number | null;
  readonly barriers: readonly AskRouteBarrier[];
  readonly caveats: readonly string[];
  readonly recommendedRepairCount: number;
};

export const SNAP_CAVEAT_THRESHOLD_M = 50;

/**
 * Cities whose street network is not in the live database yet, so the route service answers 503
 * for them (docs/DEPLOYMENT.md). Their listed trips still work in the form below.
 */
const SAVED_TRIPS_ONLY: ReadonlySet<string> = new Set(["dc", "seattle", "fremont"]);

/** Says why a route check failed, naming the cities that can answer when this one cannot. */
export function askServiceMessage(citySlug: string, cityName: string, message: string): string {
  const isOutage = /^(The route service could not|Cannot reach the route service)/.test(message);
  if (!isOutage || !SAVED_TRIPS_ONLY.has(citySlug)) return message;
  return `Live route questions are not available for ${cityName} yet, because its street network is not loaded. Pick one of its listed trips in the form below, or ask about Chicago, St. Louis, Columbus, Pittsburgh, Paterson or Teaneck.`;
}

// Each example is checked against the live API: both places sit inside a city's bundled street
// network, and the first two change once the plan's repairs are made.
export const EXAMPLE_QUESTIONS: readonly string[] = [
  "Can I get from Damen & Jackson to the CORE Center in a wheelchair?",
  "Can I get from Damen Blue Line Station to Jesse Brown VA Medical Center in a wheelchair?",
  "Can I get from Lindell at Euclid Eastbound to Schlafly Library in a wheelchair?",
];

const EXTRA_ALIASES: Readonly<Record<string, readonly string[]>> = {
  "The George Washington University Hospital": ["gw hospital", "gwu hospital", "george washington"],
  "Washington Union Station": ["union station", "dc union station"],
  "Martin Luther King Jr. Memorial Library": ["mlk library", "mlk memorial library"],
  "Harborview Medical Center": ["harborview", "harborview hospital"],
  "King Street Station": ["king street", "king st station"],
  "Seattle Public Library - Central Library": ["central library", "seattle library"],
  "Fremont BART Station": ["fremont bart", "bart", "bart station"],
  "Washington Health": ["washington hospital", "washington health"],
  "Fremont Main Library": ["fremont library", "main library"],
};

/**
 * Public places inside Chicago's 2 km street network (Illinois Medical District), at the
 * coordinates OpenStreetMap gives them in data/networks/chicago.json, so questions resolve
 * to points the route service can reach.
 */
const LANDMARK_PLACES: readonly AskPlace[] = [
  {
    id: "chicago:damen-jackson",
    name: "Damen & Jackson",
    aliases: ["damen and jackson", "damen jackson"],
    citySlug: "chicago",
    cityName: "Chicago, IL",
    category: "transit_station",
    location: { lat: 41.8771923, lng: -87.6766493 },
  },
  {
    id: "chicago:core-center",
    name: "Ruth M. Rothstein CORE Center",
    aliases: ["core center", "the core center", "rothstein core center"],
    citySlug: "chicago",
    cityName: "Chicago, IL",
    category: "healthcare",
    location: { lat: 41.8745177, lng: -87.6771066 },
  },
  {
    id: "chicago:damen-blue-line",
    name: "Damen Blue Line Station",
    aliases: ["damen blue line", "damen station"],
    citySlug: "chicago",
    cityName: "Chicago, IL",
    category: "transit_station",
    location: { lat: 41.8756801, lng: -87.6763589 },
  },
  {
    id: "chicago:jesse-brown-va",
    name: "Jesse Brown VA Medical Center",
    aliases: ["jesse brown va", "jesse brown", "va medical center", "va hospital"],
    citySlug: "chicago",
    cityName: "Chicago, IL",
    category: "healthcare",
    location: { lat: 41.8700084, lng: -87.6780296 },
  },
];

export const ASK_PLACES: readonly AskPlace[] = [
  ...CITIES.flatMap((city) =>
    city.places.map((place, index) => ({
      id: `${city.slug}:place-${index}`,
      name: place.name,
      aliases: EXTRA_ALIASES[place.name] ?? [],
      citySlug: city.slug,
      cityName: city.name,
      category: place.category,
      location: { lat: place.latitude, lng: place.longitude },
    })),
  ),
  ...LANDMARK_PLACES,
];

const WHEELCHAIR_RE =
  /\b(wheelchair|power\s*chair|powerchair|mobility\s+scooter|step[- ]?free|ramp\s+access)\b/i;
const LOW_VISION_RE = /\b(low[- ]?vision|blind|visually\s+impaired|white\s+cane|cane)\b/i;
const PEDESTRIAN_RE = /\b(pedestrian|on\s+foot|walking|walk)\b/i;

const MODE_PHRASE_RE =
  /\b(?:in|with|by|using|on|as|for)\s+(?:a\s+|an\s+|my\s+)?(?:wheelchair(?:\s+user)?|power\s*chair|powerchair|mobility\s+scooter|low[- ]?vision(?:\s+pedestrian)?|blind(?:\s+pedestrian)?|white\s+cane|cane|pedestrian|foot)\b/gi;

const LEADING_SCAFFOLD_RE =
  /^(?:please\s+)?(?:can\s+i|could\s+i|is\s+it\s+possible\s+to|how\s+(?:do|can)\s+i|is\s+there\s+a(?:\s+step[- ]?free|\s+wheelchair|\s+accessible)?\s+(?:way|path|route)|find\s+a\s+route|check\s+(?:a\s+)?route|route|directions|get|go|travel|walk|roll)\b[\s,:]*/i;

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function tokenize(text: string): readonly string[] {
  const clean = normalizeText(text);
  return clean ? clean.split(" ") : [];
}

function detectProfile(question: string): {
  readonly profile: AskProfile;
  readonly profileInferred: boolean;
} {
  if (WHEELCHAIR_RE.test(question)) return { profile: "wheelchair", profileInferred: false };
  if (LOW_VISION_RE.test(question)) return { profile: "low_vision", profileInferred: false };
  if (PEDESTRIAN_RE.test(question)) return { profile: "pedestrian", profileInferred: false };
  return { profile: "wheelchair", profileInferred: true };
}

function cleanPlaceFragment(fragment: string): string {
  return fragment
    .replace(MODE_PHRASE_RE, " ")
    .replace(/\b(?:wheelchair|step[- ]?free|accessible|route|safely|today)\b/gi, " ")
    .replace(/[?!.,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parse a natural-language route question into origin, destination, and traveler profile. */
export function parseRouteQuestion(raw: string): ParsedRouteQuestion | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const { profile, profileInferred } = detectProfile(trimmed);
  const withoutModes = trimmed
    .replace(MODE_PHRASE_RE, " ")
    .replace(/[?!.]+$/g, "")
    .trim();

  const fromTo = /\bfrom\s+(.+?)\s+to\s+(.+)$/i.exec(withoutModes);
  if (fromTo) {
    const originText = cleanPlaceFragment(fromTo[1]);
    const destinationText = cleanPlaceFragment(fromTo[2]);
    if (originText && destinationText) {
      return { raw: trimmed, originText, destinationText, profile, profileInferred };
    }
  }

  const betweenAnd = /\bbetween\s+(.+?)\s+and\s+(.+)$/i.exec(withoutModes);
  if (betweenAnd) {
    const originText = cleanPlaceFragment(betweenAnd[1]);
    const destinationText = cleanPlaceFragment(betweenAnd[2]);
    if (originText && destinationText) {
      return { raw: trimmed, originText, destinationText, profile, profileInferred };
    }
  }

  const stripped = withoutModes.replace(LEADING_SCAFFOLD_RE, "").trim();
  const bareTo = /^(.+?)\s+to\s+(.+)$/i.exec(stripped);
  if (bareTo) {
    const originText = cleanPlaceFragment(bareTo[1]);
    const destinationText = cleanPlaceFragment(bareTo[2]);
    if (originText && destinationText) {
      return { raw: trimmed, originText, destinationText, profile, profileInferred };
    }
  }

  return null;
}

function scoreCandidate(query: string, candidate: string): number {
  const qNorm = normalizeText(query);
  const cNorm = normalizeText(candidate);
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 100;
  if (cNorm.includes(qNorm) || qNorm.includes(cNorm)) return 80;

  const qTokens = tokenize(qNorm);
  const cTokens = tokenize(cNorm);
  if (!qTokens.length || !cTokens.length) return 0;

  const matched = qTokens.filter((qt) =>
    cTokens.some(
      (ct) =>
        ct === qt || (qt.length >= 3 && ct.startsWith(qt)) || (ct.length >= 4 && qt.startsWith(ct)),
    ),
  );
  if (matched.length === 0) return 0;
  const coverage = matched.length / qTokens.length;
  if (coverage < 0.6) return 0;
  return Math.round(coverage * 70);
}

/** Return matching places ranked best-first for a place query string. */
export function findMatchingPlaces(
  query: string,
  places: readonly AskPlace[] = ASK_PLACES,
): readonly AskPlace[] {
  const scored = places
    .map((place) => {
      const names = [place.name, ...place.aliases];
      const best = Math.max(...names.map((label) => scoreCandidate(query, label)));
      return { place, best };
    })
    .filter(({ best }) => best > 0)
    .toSorted((a, b) => b.best - a.best);
  return scored.map(({ place }) => place);
}

/** Parse a question and match both ends to a single covered city when possible. */
export function resolveRouteQuestion(
  raw: string,
  places: readonly AskPlace[] = ASK_PLACES,
): ResolvedQuestion {
  if (!raw.trim()) {
    return {
      ok: false,
      reason: "empty",
      message:
        'Type a question such as "Can I get from Damen & Jackson to the CORE Center in a wheelchair?"',
    };
  }

  const parsed = parseRouteQuestion(raw);
  if (!parsed) {
    return {
      ok: false,
      reason: "unparseable",
      message:
        'Ask using "from [start] to [destination]", such as "Can I get from Fremont BART to Washington Health in a wheelchair?"',
    };
  }

  const originMatches = findMatchingPlaces(parsed.originText, places);
  if (originMatches.length === 0) {
    return {
      ok: false,
      reason: "origin_not_found",
      parsed,
      message: `Could not find "${parsed.originText}" in the mapped city places. Try one of the example questions below.`,
    };
  }

  const destMatches = findMatchingPlaces(parsed.destinationText, places);
  if (destMatches.length === 0) {
    return {
      ok: false,
      reason: "destination_not_found",
      parsed,
      origin: originMatches[0],
      message: `Could not find "${parsed.destinationText}" in the mapped city places. Try one of the example questions below.`,
    };
  }

  // Prefer a pair in the same city so ambiguous names like "Union Station" match the destination's city.
  let chosenOrigin: AskPlace | undefined;
  let chosenDest: AskPlace | undefined;
  for (const origin of originMatches) {
    const sameCityDest = destMatches.find((dest) => dest.citySlug === origin.citySlug);
    if (sameCityDest) {
      chosenOrigin = origin;
      chosenDest = sameCityDest;
      break;
    }
  }

  if (!chosenOrigin || !chosenDest) {
    return {
      ok: false,
      reason: "different_cities",
      parsed,
      origin: originMatches[0],
      destination: destMatches[0],
      message: `${originMatches[0].name} (${originMatches[0].cityName}) and ${destMatches[0].name} (${destMatches[0].cityName}) are in different cities.`,
    };
  }

  if (chosenOrigin.id === chosenDest.id) {
    return {
      ok: false,
      reason: "same_place",
      parsed,
      origin: chosenOrigin,
      destination: chosenDest,
      message: `Start and destination both matched ${chosenOrigin.name}. Name two different places.`,
    };
  }

  const dataset = `city:${chosenOrigin.citySlug}` as CityDataset;
  return {
    ok: true,
    parsed,
    citySlug: chosenOrigin.citySlug,
    cityName: chosenOrigin.cityName,
    dataset,
    budget: defaultBudget(PILOT_DATASET),
    origin: chosenOrigin,
    destination: chosenDest,
  };
}

/** Combine street route analysis results into a plain-language answer with barriers and caveats. */
export function buildAskRouteAnswer(
  resolved: Extract<ResolvedQuestion, { readonly ok: true }>,
  analysis: StreetRouteAnalysis,
): AskRouteAnswer {
  const { current, after_repairs: after } = analysis;
  const profileName = profileLabel(resolved.parsed.profile).toLowerCase();

  let headline: string;
  let summary: string;
  if (current.status === "accessible") {
    const dist = distanceText(current);
    headline =
      current.distance_m === null
        ? "Modeled route found"
        : `Modeled route found (${wholeMeters(current.distance_m)})`;
    summary = `A modeled ${profileName} route from ${resolved.origin.name} to ${resolved.destination.name} is ${dist} with ${current.barriers_on_route.length} recorded barrier${current.barriers_on_route.length === 1 ? "" : "s"} on the path.`;
  } else if (current.status === "uncertain") {
    headline = "Modeled route depends on unverified barriers";
    summary = `A modeled ${profileName} route from ${resolved.origin.name} to ${resolved.destination.name} exists only if unverified barriers on the path are absent (${current.barriers_on_route.length} recorded barrier${current.barriers_on_route.length === 1 ? "" : "s"} on route).`;
  } else {
    headline = "No modeled route found";
    summary =
      current.reason === "barrier"
        ? `No modeled ${profileName} route was found from ${resolved.origin.name} to ${resolved.destination.name} because recorded barriers block every mapped path.`
        : `No modeled ${profileName} route was found from ${resolved.origin.name} to ${resolved.destination.name} within the mapped street network.`;
  }

  let afterRepairsSummary: string;
  if (current.status !== "accessible" && after.status === "accessible") {
    afterRepairsSummary = `After the city's modeled repairs, a route opens (${distanceText(after)}).`;
  } else if (after.status === "accessible" && current.status === "accessible") {
    afterRepairsSummary = `With modeled repairs, the route remains modeled as accessible (${distanceText(after)}).`;
  } else if (after.status === "uncertain") {
    afterRepairsSummary =
      "Even after modeled repairs, the path still depends on unverified barriers.";
  } else {
    afterRepairsSummary =
      "The city's current modeled repair plan does not open a route for this trip.";
  }

  const seen = new Set<string>();
  const barriers: AskRouteBarrier[] = [];
  for (const item of current.barriers_on_route) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      barriers.push({ ...item, role: "on_route" });
    }
  }
  for (const item of current.barriers_avoided) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      barriers.push({ ...item, role: "avoided" });
    }
  }

  const caveats: string[] = [
    "Modeled estimate only — not an official inspection, ADA compliance determination, or safe-route guarantee.",
    "Barrier records come from volunteer street-photo labels or OpenStreetMap tags and may be incomplete or out of date.",
  ];

  const unverifiedCount = barriers.filter((b) => !b.verified).length;
  if (unverifiedCount > 0 || current.status === "uncertain") {
    caveats.push(
      `${unverifiedCount} recorded barrier${unverifiedCount === 1 ? "" : "s"} along or near this route ${unverifiedCount === 1 ? "has" : "have"} not been verified on site.`,
    );
  }

  const maxSnap = Math.max(analysis.origin.snap_distance_m, analysis.destination.snap_distance_m);
  if (maxSnap > SNAP_CAVEAT_THRESHOLD_M) {
    caveats.push(
      `At least one point was snapped ${wholeMeters(maxSnap)} to the nearest mapped street in the ${resolved.cityName} focus area; streets outside that box are not modeled.`,
    );
  }

  if (resolved.parsed.profileInferred) {
    caveats.push(
      "Assumed a wheelchair traveler because no mobility profile was stated in the question.",
    );
  }

  return {
    resolved,
    status: current.status,
    statusLabel: STATUS_WORDS[current.status],
    headline,
    summary,
    afterRepairsSummary,
    distanceM: current.distance_m,
    barriers,
    caveats,
    recommendedRepairCount: analysis.recommended_repair_ids.length,
  };
}
