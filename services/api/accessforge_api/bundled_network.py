"""Read an attributed, offline OSM street extract."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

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
PLANS_PATH = Path("data") / "plans"
REPO_ROOT = Path(__file__).resolve().parents[3]
MAX_SAMPLE_ORIGINS = 24
MAX_CITIES = 16


def _bundled_file(folder: Path, slug: str) -> Path | None:
    paths = (root / folder / f"{slug}.json" for root in (REPO_ROOT, Path.cwd()))
    return next((path for path in paths if path.is_file()), None)


def load_bundled_network(slug: str) -> PilotNetwork | None:
    """Return None when no reviewed extract was bundled for the city."""
    path = _bundled_file(NETWORKS_PATH, slug)
    return _read_network(path, slug) if path else None


@lru_cache(maxsize=MAX_CITIES)
def _bundled_plans(slug: str) -> dict[str, list[dict[str, Any]]]:
    path = _bundled_file(PLANS_PATH, slug)
    if path is None:
        raise ValueError(f"No plans were worked out for {slug}")
    plans: dict[str, list[dict[str, Any]]] = json.loads(path.read_text("utf-8"))
    return plans


def bundled_choice(slug: str, budget: float, equity_weighting: bool) -> tuple[str, ...]:
    """The repairs scripts/plan_bundled_cities.py chose for the largest budget within this one."""
    plans = _bundled_plans(slug)["weighted" if equity_weighting else "unweighted"]
    affordable = [plan["repair_ids"] for plan in plans if plan["budget"] <= budget]
    return tuple(affordable[-1]) if affordable else ()


def _city_metadata(path: Path, name: str) -> list[Any] | None:
    metadata = path.parent / "metadata" / f"{name}.json"
    if metadata.is_file():
        rows: list[Any] | None = json.loads(metadata.read_text(encoding="utf-8"))[
            "cities"
        ].get(path.stem)
        return rows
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
    known_clinics = _city_metadata(path, "clinic_ids")
    clinic_ids = frozenset(
        d["id"]
        for d in destinations
        if d.get("clinic", d["id"] in (known_clinics or ()))
    )
    population = _city_metadata(path, "population_origins")
    impact_origins = (
        tuple(
            Origin(row["id"], row["node"], row["population"], "all")
            for row in population
        )
        if population is not None
        else None
    )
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
        clinic_ids=clinic_ids,
        impact_origins=impact_origins,
    )
