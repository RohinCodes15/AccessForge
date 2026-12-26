import type { Map as MapLibreMap } from "maplibre-gl";
import { STAGE_COLORS } from "@/lib/stage-colors";

// The basemap arrives in daytime greys. These are the same streets at blue hour, on the dark stage
// every map stands on (styles/tokens.css). Water is blue, so it never passes for a park.
const NIGHT = {
  land: STAGE_COLORS.canvas,
  block: "#193331",
  park: "#1d4437",
  water: "#1d4d66",
  building: "#23423f",
  minorRoad: "#44706a",
  path: "#50807a",
  rail: "#355854",
  boundary: "#6b8f89",
  label: "#d5e2de",
  waterLabel: STAGE_COLORS.info,
  halo: STAGE_COLORS.well,
} as const;

// Main roads are lit by sodium lamps, as cities are when seen from the air. Dark enough for routes,
// stairs and the lit paths to stand out on them (map-night.test.ts).
const LIT_ROAD = "#75602f";
const LIT_ROAD_EDGE = "#3d4231";
const ROAD_GLOW = STAGE_COLORS.lamp;
const ROAD_GLOW_LAYER = "af-road-glow";
const MAIN_ROAD_CLASSES = ["motorway", "trunk", "primary", "secondary"];
const LABEL_HALO_PX = 1.4;

type StyleLayer = {
  readonly id: string;
  readonly type?: string;
  readonly source?: string;
  readonly "source-layer"?: string;
};
type Paint = Readonly<Record<string, string | number>>;
type PaintName = Parameters<MapLibreMap["setPaintProperty"]>[1];

const isMainRoad = (id: string) => /motorway|trunk|primary|major/.test(id);
const isRoadEdge = (id: string) => /casing/.test(id);

function linePaint({ id, "source-layer": group }: StyleLayer): Paint {
  if (group === "waterway") return { "line-color": NIGHT.water };
  if (group === "boundary") return { "line-color": NIGHT.boundary };
  if (/rail/.test(id)) return { "line-color": NIGHT.rail };
  if (isMainRoad(id)) return { "line-color": isRoadEdge(id) ? LIT_ROAD_EDGE : LIT_ROAD };
  return { "line-color": /path|pier/.test(id) ? NIGHT.path : NIGHT.minorRoad };
}

function fillPaint({ "source-layer": group }: StyleLayer): Paint {
  if (group === "water") return { "fill-color": NIGHT.water };
  if (group === "park" || group === "landcover") return { "fill-color": NIGHT.park };
  if (group === "building")
    return { "fill-color": NIGHT.building, "fill-outline-color": NIGHT.building };
  return { "fill-color": NIGHT.block };
}

/** The night paint of one basemap layer, chosen by what it draws rather than by its exact name. */
export function nightPaint(layer: StyleLayer): Paint {
  if (layer.type === "background") return { "background-color": NIGHT.land };
  if (layer.type === "fill") return fillPaint(layer);
  if (layer.type === "line") return linePaint(layer);
  if (layer.type === "symbol") {
    const isWater = /water/.test(layer["source-layer"] ?? "");
    return {
      "text-color": isWater ? NIGHT.waterLabel : NIGHT.label,
      "text-halo-color": NIGHT.halo,
      "text-halo-width": LABEL_HALO_PX,
    };
  }
  return {};
}

/** Pools of light along the main roads, beneath the first road the basemap draws. */
function addRoadGlow(map: MapLibreMap, layers: readonly StyleLayer[]): void {
  const firstRoad = layers.find(
    (layer) => layer.type === "line" && layer["source-layer"] === "transportation",
  );
  if (!firstRoad?.source) return;
  map.addLayer(
    {
      id: ROAD_GLOW_LAYER,
      type: "line",
      source: firstRoad.source,
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", MAIN_ROAD_CLASSES]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ROAD_GLOW,
        "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 10, 5, 14, 20, 18, 90],
        "line-blur": ["interpolate", ["exponential", 1.4], ["zoom"], 10, 4, 14, 16, 18, 70],
        "line-opacity": 0.16,
      },
    },
    firstRoad.id,
  );
}

/** Turns the loaded basemap to night. Call on "style.load", before the map draws its first frame. */
export function paintNight(map: MapLibreMap): void {
  const layers: readonly StyleLayer[] = map.getStyle()?.layers ?? [];
  layers.forEach((layer) => {
    // Road number shields are pictures in daytime colours, and nobody on foot needs them.
    if (/shield/.test(layer.id)) {
      map.setLayoutProperty(layer.id, "visibility", "none");
      return;
    }
    Object.entries(nightPaint(layer)).forEach(([name, value]) =>
      map.setPaintProperty(layer.id, name as PaintName, value),
    );
  });
  addRoadGlow(map, layers);
}
