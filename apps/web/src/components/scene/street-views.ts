import type { StreetView } from "./street-scene";

// What each page's heading looks at on the street corner, and the part of the story it plays:
// from and to are shares of the whole story, as in block-story.

export const STREET_VIEWS = {
  /** Barricades land as the windows come on, and the traveller stops in front of one. */
  report: {
    shot: { x: 200, z: 250, tall: 240, angle: 0.8, elevation: 0.34 },
    from: 0,
    to: 0.3,
    isEvening: true,
  },
  /** The lifted slab, with its cones. */
  verify: { shot: { x: 382, z: 148, tall: 145, angle: 0.52, elevation: 0.4 }, from: 0, to: 0.15 },
  /** Both ramps and the slab are repaired together. */
  planner: {
    shot: { x: 262, z: 200, tall: 250, angle: 0.72, elevation: 0.52 },
    from: 0.42,
    to: 0.66,
  },
  /** The whole trip opens, from door to door. */
  routes: {
    shot: { x: 290, z: 190, tall: 300, angle: 0.72, elevation: 0.5 },
    from: 0.64,
    to: 0.82,
  },
  /** Someone arrives at the library. */
  trips: { shot: { x: 430, z: 150, tall: 175, angle: 0.5, elevation: 0.3 }, from: 0.7, to: 0.8 },
  /** One barricade goes and its ramp is finished. */
  track: {
    shot: { x: 312, z: 152, tall: 135, angle: 0.62, elevation: 0.46 },
    from: 0.45,
    to: 0.66,
  },
  /** Windows come on all over the corner. */
  pilot: { shot: { x: 236, z: 170, tall: 380, angle: 0.785, elevation: 0.42 }, from: 0.82, to: 1 },
  /** From high up, the way a map sees it. */
  credits: { shot: { x: 262, z: 200, tall: 430, angle: 0.785, elevation: 1.02 }, from: 0.8, to: 1 },
  /** Over the raised domes of a new ramp. */
  accessibility: {
    shot: { x: 182, z: 262, tall: 125, angle: 0.92, elevation: 0.44 },
    from: 0.63,
    to: 0.71,
  },
  /** How the home page ends: the open trip at night, seen from the street. */
  closing: {
    shot: { x: 330, z: 176, tall: 300, angle: 0.92, elevation: 0.2 },
    from: 0.64,
    to: 1,
  },
  /** The house where the trip starts. */
  news: { shot: { x: 128, z: 396, tall: 165, angle: 0.8, elevation: 0.34 }, from: 0, to: 0 },
} as const satisfies Record<string, StreetView>;

export type StreetViewName = keyof typeof STREET_VIEWS;
