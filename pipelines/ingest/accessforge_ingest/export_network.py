"""Export a small, connected OSM extract for the city's offline planning fallback."""

import argparse
import json
from math import cos, hypot, radians
from pathlib import Path
from typing import Any

from . import osm
from .areas import METERS_PER_DEGREE_LAT, BBox
from .connectivity import largest_component

MAX_LINK_M = 200


def export_network(
    slug: str, bbox: BBox, elements: list[dict[str, Any]]
) -> dict[str, Any]:
    network, _ = largest_component(osm.parse(elements, bbox))
    longitude_scale = METERS_PER_DEGREE_LAT * cos(
        radians((bbox.south + bbox.north) / 2)
    )

    def position(lon: float, lat: float) -> tuple[float, float]:
        return (
            (lon - bbox.west) * longitude_scale,
            (lat - bbox.south) * METERS_PER_DEGREE_LAT,
        )

    vertices = sorted(
        {key for edge in network.edges for key in (edge.node_ids[0], edge.node_ids[-1])}
    )
    coordinates = {key: (node.lon, node.lat) for key, node in network.nodes.items()}
    positions = {key: position(*point) for key, point in coordinates.items()}
    edges = [
        {
            "id": f"way/{edge.osm_way_id}:{index}",
            "u": str(edge.node_ids[0]),
            "v": str(edge.node_ids[-1]),
            "kind": edge.kind,
            "geometry": [coordinates[key] for key in edge.node_ids],
            "length_m": sum(
                hypot(
                    positions[a][0] - positions[b][0], positions[a][1] - positions[b][1]
                )
                for a, b in zip(edge.node_ids, edge.node_ids[1:])
            ),
        }
        for index, edge in enumerate(network.edges)
    ]
    destinations = []
    anchors = []
    for dest in network.destinations:
        x, y = position(dest.lon, dest.lat)
        distance, node = min(
            (hypot(x - positions[n][0], y - positions[n][1]), n) for n in vertices
        )
        if distance <= MAX_LINK_M:
            destinations.append(
                {
                    "id": dest.osm_ref,
                    "category": dest.category,
                    "clinic": dest.category == "healthcare" and dest.equity_anchor,
                    "coordinates": [dest.lon, dest.lat],
                    "name": dest.name,
                    "node": str(node),
                }
            )
            if dest.equity_anchor:
                anchors.append((x, y))
    if not destinations:
        raise ValueError("Extract must contain at least one linked OSM destination")
    kerbs = [k.osm_id for k in network.raised_kerbs if k.osm_id in vertices]
    return {
        "city": slug,
        "source": "OpenStreetMap",
        "license": "ODbL-1.0",
        "attribution": "© OpenStreetMap contributors",
        "source_url": f"{osm.OSM_MAP_URL}?bbox={bbox.west},{bbox.south},{bbox.east},{bbox.north}",
        "nodes": {str(key): coordinates[key] for key in vertices},
        "positions_m": {str(key): positions[key] for key in vertices},
        "edges": edges,
        "destinations": destinations,
        "raised_kerbs": [str(key) for key in kerbs],
        "priority_repair_ids": [
            f"repair:osm:node/{key}"
            for key in kerbs
            if any(
                hypot(positions[key][0] - x, positions[key][1] - y) <= MAX_LINK_M
                for x, y in anchors
            )
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug")
    parser.add_argument(
        "--bbox", type=float, nargs=4, required=True, help="south west north east"
    )
    parser.add_argument(
        "--input", type=Path, help="saved OSM API JSON; omit to fetch from OSM"
    )
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    bbox = BBox(*args.bbox)
    elements = (
        json.loads(args.input.read_text())["elements"]
        if args.input
        else osm.fetch(bbox)
    )
    args.output.write_text(
        json.dumps(export_network(args.slug, bbox, elements), indent=2) + "\n"
    )


if __name__ == "__main__":
    main()
