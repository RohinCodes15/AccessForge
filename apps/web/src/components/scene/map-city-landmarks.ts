import type { Part } from "./street-kit";

// Where the landmarks from the cities' cards really stand. Positions, directions and heights are
// from OpenStreetMap; the shapes are simplified (landmarks.ts). The towers of Chicago and Columbus are
// missing because the map already has every part of them, and Paterson's because it is a waterfall in
// a gorge, which a flat map has no room for.

export type LandmarkSpot = {
  readonly id: string;
  readonly lng: number;
  readonly lat: number;
  /** Degrees counter-clockwise from facing south. */
  readonly turn: number;
  /** Metres per unit of the model: across, up and deep. */
  readonly size: readonly [number, number, number];
  /** Mapped buildings with their middle this near make way for it. */
  readonly clearM: number;
};

export const LANDMARK_SPOTS: readonly LandmarkSpot[] = [
  {
    id: "dc",
    lng: -77.035243,
    lat: 38.889475,
    turn: 0,
    size: [2.2, 2.17, 2.2],
    clearM: 20,
  },
  {
    id: "seattle",
    lng: -122.349304,
    lat: 47.620507,
    turn: 0,
    size: [1.25, 2.24, 1.25],
    clearM: 24,
  },
  {
    id: "fremont",
    lng: -122.048711,
    lat: 37.557964,
    turn: 17.9,
    size: [0.4, 0.27, 0.4],
    clearM: 14,
  },
  {
    id: "pittsburgh",
    lng: -80.003316,
    lat: 40.445564,
    turn: 106,
    size: [4.25, 1.15, 1.6],
    clearM: 0,
  },
  {
    id: "st-louis",
    lng: -90.184969,
    lat: 38.624612,
    turn: 70,
    size: [3.1, 2.6, 2.4],
    // The map draws the arch as steps of blocks.
    clearM: 110,
  },
  {
    id: "teaneck",
    lng: -73.996542,
    lat: 40.910919,
    turn: 79.9,
    size: [1.55, 0.6, 2.3],
    clearM: 40,
  },
];

/** The bridge's road on the map: just above the river, where the map draws the road. */
const DECK = 1.5;

/** The models take a moment to load, so only maps that show one ask for them. */
export async function landmarkParts(id: string): Promise<readonly Part[]> {
  const models = await import("./landmarks");
  const parts: Readonly<Record<string, readonly Part[]>> = {
    dc: models.dc,
    seattle: models.seattle,
    fremont: models.fremont,
    pittsburgh: models.yellowBridge(DECK),
    "st-louis": models.stLouis,
    teaneck: models.teaneck,
  };
  return parts[id] ?? [];
}
