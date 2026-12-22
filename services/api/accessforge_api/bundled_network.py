"""Read an attributed, offline OSM street extract."""

import json
from pathlib import Path

from accessforge_engine.contract import (
    Barrier,
    Destination,
    Edge,
    Node,
    Origin,
    ProblemInstance,
)
from accessforge_engine.repair_pricing import price_repair
from accessforge_engine.synthetic import SyntheticNetwork

from .pilot_network import PROFILES, STEPS_SEVERITY, PilotNetwork

NETWORKS_PATH = Path("data") / "networks"
REPO_ROOT = Path(__file__).resolve().parents[3]
MAX_SAMPLE_ORIGINS = 24


def load_bundled_network(slug: str) -> PilotNetwork | None:
    """Return None when no reviewed extract was bundled for the city."""
    for root in (REPO_ROOT, Path.cwd()):
        path = root / NETWORKS_PATH / f"{slug}.json"
        if path.is_file():
            return _read_network(path, slug)
    return None


def _read_network(path: Path, slug: str) -> PilotNetwork:
    data = json.loads(path.read_text(encoding="utf-8"))
    if (
        data["city"] != slug
        or data["source"] != "OpenStreetMap"
        or data["license"] != "ODbL-1.0"
    ):
        raise ValueError(f"Incorrect city or provenance in {path.name}")
    coordinates = {
        key: (float(lon), float(lat)) for key, (lon, lat) in data["nodes"].items()
    }
    if any(
        not (-180 <= lon <= 180 and -90 <= lat <= 90)
        for lon, lat in coordinates.values()
    ):
        raise ValueError(f"Invalid street coordinates in {path.name}")
    ordered = sorted(coordinates, key=coordinates.__getitem__)
    stride = max(1, (len(ordered) + MAX_SAMPLE_ORIGINS - 1) // MAX_SAMPLE_ORIGINS)
    edges = tuple(
        Edge(item["id"], item["u"], item["v"], item["length_m"], {"kind": item["kind"]})
        for item in data["edges"]
    )
    kerbs = tuple(
        Barrier(f"osm:node/{key}", None, key, "missing_curb_ramp", 4, 0.5)
        for key in data["raised_kerbs"]
    )
    steps = tuple(
        Barrier(f"steps:{edge.id}", edge.id, None, "steps", STEPS_SEVERITY, 1)
        for edge in edges
        if edge.attrs["kind"] == "steps"
    )
    prices = tuple(price_repair(barrier) for barrier in kerbs)
    destinations = data["destinations"]
    instance = ProblemInstance(
        edges=edges,
        barriers=kerbs + steps,
        repairs=tuple(price.repair for price in prices),
        profiles=PROFILES,
        nodes=tuple(Node(key) for key in coordinates),
        origins=tuple(
            Origin(key, key, 1, "modeled sample") for key in ordered[::stride]
        ),
        destinations=tuple(
            Destination(d["id"], d["node"], d["category"], 1) for d in destinations
        ),
    )
    return PilotNetwork(
        SyntheticNetwork(
            instance,
            {key: (float(x), float(y)) for key, (x, y) in data["positions_m"].items()},
        ),
        {d["id"]: d["name"] for d in destinations},
        coordinates,
        {
            item["id"]: json.dumps(
                {"type": "LineString", "coordinates": item["geometry"]}
            )
            for item in data["edges"]
        },
        frozenset(data["priority_repair_ids"]),
        {price.repair.id: price.sources for price in prices},
        bundled=True,
    )
