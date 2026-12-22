import type { LngLat } from "./barriers";
import { improvedTrip, tripPast, type Stop, type Trip } from "./city-planning";
import { placeCategory } from "./place-categories";
import { WHEELCHAIR_PROFILE } from "./places-reconnected";
import { recommended, type Network, type Plan } from "./planning-api";

// What the homes and places of a network are called wherever a trip is picked or described.
// The engine's own ids ("o0", a census block, a UUID) never reach the page.

type Home = Network["origins"][number];
type Place = Network["destinations"][number];

const CENSUS_BLOCK = /^\d{15}$/;
/** A census block id ends in the block's own number. */
const BLOCK_DIGITS = 4;
const GRID_ROW = /^row(\d+)$/;
const EVERYONE = "all";

const numberOf = (items: readonly { readonly id: string }[], id: string) =>
  items.findIndex((item) => item.id === id) + 1;

/** A neighborhood of a network: one name for everyone, the rows of a grid counted from 1. */
export function groupName(group: string): string {
  const [, row] = GRID_ROW.exec(group) ?? [];
  if (row) return `Row ${Number(row) + 1}`;
  return group === EVERYONE ? "All homes" : group.charAt(0).toUpperCase() + group.slice(1);
}

/** "Homes 12" for a census block, "Home 1" for a single one. */
export function homeName(network: Network, id: string): string {
  return `${CENSUS_BLOCK.test(id) ? "Homes" : "Home"} ${numberOf(network.origins, id)}`;
}

export function homeLabel(network: Network, home: Home): string {
  if (CENSUS_BLOCK.test(home.id))
    return `${homeName(network, home.id)}, census block ${home.id.slice(-BLOCK_DIGITS)}`;
  return `${homeName(network, home.id)} (${groupName(home.group)})`;
}

/** Its own name; else its kind on a real map, or a number in a made-up network. */
export function placeShortName(network: Network, id: string): string {
  const place = network.destinations.find((item) => item.id === id);
  if (!place) return id;
  if (place.name) return place.name;
  return network.nodes[0]?.lng == null
    ? `Destination ${numberOf(network.destinations, id)}`
    : placeCategory(place.category).label;
}

export function placeLabel(network: Network, place: Place): string {
  const name = placeShortName(network, place.id);
  const kind = placeCategory(place.category).label;
  return name === kind ? kind : `${name} (${kind})`;
}

/** The ends a trip can have; a saved plan has routes between some homes and places only. */
export function tripEnds({
  network,
  saved,
}: Pick<Plan, "network" | "saved">): Pick<Network, "origins" | "destinations"> {
  if (!saved) return network;
  return {
    origins: network.origins.filter(({ id }) => saved.origin_ids.includes(id)),
    destinations: network.destinations.filter(({ id }) => saved.destination_ids.includes(id)),
  };
}

/** The trip a plan improves most, or one that passes its first repair. */
export function suggestedTrip(plan: Plan): Trip | null {
  const best = recommended(plan);
  return (
    plan.saved?.trip ??
    improvedTrip(best, WHEELCHAIR_PROFILE) ??
    tripPast(plan.network, best.selected_repair_ids[0])
  );
}

/** The listed stop closest to a point; near enough on a flat map of one neighborhood. */
export function nearestStop<S extends Stop>(
  stops: readonly S[],
  { lng, lat }: LngLat,
): S | undefined {
  const shrink = Math.cos((lat * Math.PI) / 180);
  const away = (stop: Stop) => Math.hypot((stop.lng - lng) * shrink, stop.lat - lat);
  return stops.toSorted((a, b) => away(a) - away(b))[0];
}
