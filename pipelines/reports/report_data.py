"""Load and assemble modeled one-page city repair report data."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

CITY_NAMES: dict[str, str] = {
    "chicago": "Chicago, IL",
    "columbus": "Columbus, OH",
    "dc": "Washington, DC",
    "fremont": "Fremont, CA",
    "paterson": "Paterson, NJ",
    "pittsburgh": "Pittsburgh, PA",
    "seattle": "Seattle, WA",
    "st-louis": "St. Louis, MO",
    "teaneck": "Teaneck, NJ",
}

BARRIER_TYPE_MAP: dict[str, str] = {
    "NoCurbRamp": "missing_curb_ramp",
    "CurbRamp": "missing_curb_ramp",
    "Obstacle": "obstruction",
    "SurfaceProblem": "surface_problem",
    "NoSidewalk": "no_sidewalk",
    "missing_curb_ramp": "missing_curb_ramp",
    "obstruction": "obstruction",
    "surface_problem": "surface_problem",
    "no_sidewalk": "no_sidewalk",
    "raised_kerb": "missing_curb_ramp",
    "steps": "missing_curb_ramp",
}

BARRIER_LABELS: dict[str, str] = {
    "missing_curb_ramp": "Missing curb ramp",
    "obstruction": "Sidewalk obstruction",
    "surface_problem": "Surface problem",
    "no_sidewalk": "Missing sidewalk",
    "steep_slope": "Steep slope",
}

PANEL_REPLACEMENT_MIN_SEVERITY = 4
BBOX_PAD_FRACTION = 0.08
MIN_BBOX_SPAN_DEG = 0.0025
MAX_MAP_STREETS = 1200
MAX_MAP_BARRIERS = 800
# The planner opens at this budget (MAX_DOLLARS in apps/web/src/lib/city-planning.ts).
PLAN_BUDGET_USD = 10_000.0

_OBSTACLE_REPAIRS: tuple[tuple[str, frozenset[str]], ...] = (
    ("pole_relocation", frozenset({"pole"})),
    ("sign_relocation", frozenset({"sign", "litter/garbage", "trash/recycling can"})),
    ("sign_relocation", frozenset({"parked bike", "parked scooter/motorcycle"})),
    ("vegetation_trim", frozenset({"vegetation", "tree"})),
    ("trip_hazard_fix", frozenset({"height difference"})),
)

MODELED_DISCLAIMER = (
    "Modeled planning estimate only. Repair priorities and USD costs are derived from "
    "public municipal unit-cost benchmarks and mapped barrier data; they are not official "
    "inspections, ADA compliance determinations, or safe-route guarantees."
)


@dataclass(frozen=True)
class CostSource:
    tier: str
    name: str
    url: str


@dataclass(frozen=True)
class TopRepair:
    rank: int
    repair_id: str
    barrier_type: str
    repair_kind: str
    repair_label: str
    severity: int | None
    lon: float
    lat: float
    typical_cost_usd: float
    low_cost_usd: float
    high_cost_usd: float
    tags: tuple[str, ...]
    cost_sources: tuple[CostSource, ...]


@dataclass(frozen=True)
class MapSnapshotData:
    bbox: tuple[float, float, float, float]
    streets: tuple[tuple[tuple[float, float], ...], ...]
    barriers: tuple[tuple[float, float], ...]
    destinations: tuple[tuple[float, float, str], ...]
    repairs: tuple[TopRepair, ...]


@dataclass(frozen=True)
class CityReport:
    slug: str
    city_name: str
    generated_date: str
    modeled: bool
    disclaimer: str
    budget_usd: float | None
    total_typical_usd: float
    total_low_usd: float
    total_high_usd: float
    total_mapped_barriers: int
    top_repairs: tuple[TopRepair, ...]
    cost_sources: tuple[CostSource, ...]
    map_snapshot: MapSnapshotData


def infer_repair_kind(
    barrier_type: str, severity: int | None, tags: tuple[str, ...] = ()
) -> str:
    """Map a normalized barrier type, severity, and volunteer tags to a cost benchmark key."""
    normalized = BARRIER_TYPE_MAP.get(barrier_type, barrier_type)
    tag_set = frozenset(t.strip().lower() for t in tags if t)
    if normalized == "missing_curb_ramp":
        return "curb_ramp"
    if normalized == "obstruction":
        for kind, keywords in _OBSTACLE_REPAIRS:
            if keywords & tag_set:
                return kind
        return "object_bypass"
    sev = severity if severity is not None else PANEL_REPLACEMENT_MIN_SEVERITY
    if (
        normalized != "no_sidewalk"
        and sev < PANEL_REPLACEMENT_MIN_SEVERITY
        and "height difference" in tag_set
        and "very broken" not in tag_set
    ):
        return "trip_hazard_fix"
    return "sidewalk_panel"


def load_cost_benchmarks(costs_path: Path) -> dict[str, dict[str, Any]]:
    """Load verified public repair cost benchmarks from data/costs/repair_costs.json."""
    raw = json.loads(costs_path.read_text(encoding="utf-8"))
    if raw.get("currency") != "USD":
        raise ValueError(f"Expected USD cost benchmarks in {costs_path}")
    return dict(raw["items"])


def benchmark_sources(entry: dict[str, Any]) -> tuple[CostSource, ...]:
    """Extract ordered typical/low/high CostSource entries from a cost benchmark record."""
    sources: list[CostSource] = [
        CostSource(
            tier="typical",
            name=str(entry["source_name"]),
            url=str(entry["source_url"]),
        )
    ]
    for item in entry.get("additional_sources", ()):
        sources.append(
            CostSource(
                tier=str(item["tier"]),
                name=str(item["name"]),
                url=str(item["url"]),
            )
        )
    return tuple(sources)


def deduplicate_sources(repairs: tuple[TopRepair, ...]) -> tuple[CostSource, ...]:
    """Return unique CostSource items in deterministic order."""
    seen: set[tuple[str, str, str]] = set()
    ordered: list[CostSource] = []
    for repair in repairs:
        for src in repair.cost_sources:
            key = (src.tier, src.url, src.name)
            if key not in seen:
                seen.add(key)
                ordered.append(src)
    return tuple(ordered)


def _load_barrier_lookup(barriers_dir: Path, slug: str) -> tuple[dict[str, dict[str, Any]], list[tuple[float, float]]]:
    """Load barrier records and coordinates for a city from data/barriers/."""
    candidates = [
        barriers_dir / f"{slug}.json",
        barriers_dir / f"{slug}_barriers.geojson",
    ]
    by_id: dict[str, dict[str, Any]] = {}
    coords: list[tuple[float, float]] = []
    for path in candidates:
        if not path.is_file():
            continue
        raw = json.loads(path.read_text(encoding="utf-8"))
        if raw.get("type") == "FeatureCollection":
            for feat in raw.get("features", ()):
                props = feat.get("properties") or {}
                geom = feat.get("geometry") or {}
                pt = geom.get("coordinates")
                if not isinstance(pt, list) or len(pt) < 2:
                    continue
                lon, lat = float(pt[0]), float(pt[1])
                coords.append((lon, lat))
                bid = str(props.get("id") or props.get("label_id") or "")
                if bid:
                    by_id[bid] = {
                        "id": bid,
                        "label_type": props.get("label_type") or props.get("type") or "SurfaceProblem",
                        "severity": props.get("severity"),
                        "tags": tuple(props.get("tags") or ()),
                        "lon": lon,
                        "lat": lat,
                    }
        elif isinstance(raw.get("barriers"), list):
            for rec in raw["barriers"]:
                lon = rec.get("lon", rec.get("lng"))
                lat = rec.get("lat")
                if lon is None or lat is None:
                    continue
                lon_f, lat_f = float(lon), float(lat)
                coords.append((lon_f, lat_f))
                bid = str(rec.get("id") or "")
                if bid:
                    by_id[bid] = {
                        "id": bid,
                        "label_type": rec.get("label_type") or rec.get("type") or "SurfaceProblem",
                        "severity": rec.get("severity"),
                        "tags": tuple(rec.get("tags") or ()),
                        "lon": lon_f,
                        "lat": lat_f,
                    }
    return by_id, coords


def _load_network_context(
    networks_dir: Path, slug: str
) -> tuple[
    dict[str, tuple[float, float]],
    list[tuple[tuple[float, float], ...]],
    list[tuple[float, float, str]],
]:
    """Load node coordinates, street geometries, and clinic/transit destinations."""
    path = networks_dir / f"{slug}.json"
    if not path.is_file():
        return {}, [], []
    raw = json.loads(path.read_text(encoding="utf-8"))
    nodes: dict[str, tuple[float, float]] = {
        str(nid): (float(pt[0]), float(pt[1]))
        for nid, pt in (raw.get("nodes") or {}).items()
        if isinstance(pt, list) and len(pt) >= 2
    }
    streets: list[tuple[tuple[float, float], ...]] = []
    for edge in raw.get("edges") or ():
        geom = edge.get("geometry")
        if isinstance(geom, list) and len(geom) >= 2:
            streets.append(tuple((float(p[0]), float(p[1])) for p in geom))
        else:
            u = nodes.get(str(edge.get("u")))
            v = nodes.get(str(edge.get("v")))
            if u and v:
                streets.append((u, v))
    destinations: list[tuple[float, float, str]] = []
    for dest in raw.get("destinations") or ():
        cat = str(dest.get("category") or "")
        pt = dest.get("coordinates")
        if cat in {"healthcare", "transit"} and isinstance(pt, list) and len(pt) >= 2:
            destinations.append((float(pt[0]), float(pt[1]), cat))
    return nodes, streets, destinations


def _thin_sequence(items: list[Any], limit: int) -> tuple[Any, ...]:
    if len(items) <= limit:
        return tuple(items)
    step = len(items) / limit
    return tuple(items[int(i * step)] for i in range(limit))


def _compute_bbox(
    repairs: tuple[TopRepair, ...],
    barriers: list[tuple[float, float]],
    streets: list[tuple[tuple[float, float], ...]],
) -> tuple[float, float, float, float]:
    """Compute a padded geographic bounding box focused on the repairs and street context."""
    pts: list[tuple[float, float]] = [(r.lon, r.lat) for r in repairs]
    if not pts:
        pts = list(barriers[:200])
    if not pts:
        for line in streets[:200]:
            pts.extend(line)
    if not pts:
        return (-1.0, -1.0, 1.0, 1.0)

    min_lon = min(p[0] for p in pts)
    max_lon = max(p[0] for p in pts)
    min_lat = min(p[1] for p in pts)
    max_lat = max(p[1] for p in pts)

    # Expand tight repair clusters slightly so surrounding streets are visible.
    lon_span = max(max_lon - min_lon, MIN_BBOX_SPAN_DEG)
    lat_span = max(max_lat - min_lat, MIN_BBOX_SPAN_DEG)
    pad_lon = lon_span * BBOX_PAD_FRACTION + (MIN_BBOX_SPAN_DEG * 0.25 if max_lon - min_lon < MIN_BBOX_SPAN_DEG else 0.0)
    pad_lat = lat_span * BBOX_PAD_FRACTION + (MIN_BBOX_SPAN_DEG * 0.25 if max_lat - min_lat < MIN_BBOX_SPAN_DEG else 0.0)
    return (min_lon - pad_lon, min_lat - pad_lat, max_lon + pad_lon, max_lat + pad_lat)


def _in_bbox(lon: float, lat: float, bbox: tuple[float, float, float, float]) -> bool:
    return bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3]


def _extract_public_plan_repairs(
    plan_path: Path, benchmarks: dict[str, dict[str, Any]]
) -> tuple[float | None, tuple[TopRepair, ...]]:
    """Extract top repairs from apps/web/public/plans/<slug>.json."""
    raw = json.loads(plan_path.read_text(encoding="utf-8"))
    plans = raw.get("plans") or []
    if not plans:
        return None, ()
    # Cheapest first; the planner shows the dearest one the budget pays for.
    top_step = [s for s in plans if float(s.get("cost", 0.0)) <= PLAN_BUDGET_USD][-1]
    net = raw["network"]
    nodes = net["nodes"]
    edges = net["edges"]
    barriers = net["barriers"]
    repairs_table = net["repairs"]
    cost_sources_table = [
        CostSource(tier=str(s["tier"]), name=str(s["name"]), url=str(s["url"]))
        for s in net.get("cost_sources", ())
    ]

    result: list[TopRepair] = []
    for rank, rep_idx in enumerate(top_step.get("repairs", ()), start=1):
        b_indices, typical, low, high, src_indices = repairs_table[rep_idx]
        b_idx = b_indices[0]
        edge_idx, node_idx, b_type, sev = barriers[b_idx]
        if node_idx is not None:
            _, _, lon, lat = nodes[node_idx]
        elif edge_idx is not None:
            u_idx, v_idx, _ = edges[edge_idx]
            lon = (nodes[u_idx][2] + nodes[v_idx][2]) / 2.0
            lat = (nodes[u_idx][3] + nodes[v_idx][3]) / 2.0
        else:
            lon, lat = 0.0, 0.0

        kind = _match_benchmark_kind(float(typical), str(b_type), benchmarks)
        label = str(benchmarks[kind]["label"]) if kind in benchmarks else BARRIER_LABELS.get(str(b_type), str(b_type))
        sources = tuple(cost_sources_table[i] for i in src_indices if 0 <= i < len(cost_sources_table))
        result.append(
            TopRepair(
                rank=rank,
                repair_id=f"r{rep_idx}",
                barrier_type=BARRIER_TYPE_MAP.get(str(b_type), str(b_type)),
                repair_kind=kind,
                repair_label=label,
                severity=int(sev) if sev is not None else None,
                lon=round(float(lon), 6),
                lat=round(float(lat), 6),
                typical_cost_usd=float(typical),
                low_cost_usd=float(low),
                high_cost_usd=float(high),
                tags=(),
                cost_sources=sources,
            )
        )
    return float(top_step.get("cost", 0.0)), tuple(result)


def _match_benchmark_kind(
    typical_cost: float, barrier_type: str, benchmarks: dict[str, dict[str, Any]]
) -> str:
    for kind, entry in benchmarks.items():
        if abs(float(entry["typical"]) - typical_cost) < 1.0:
            return kind
    return infer_repair_kind(barrier_type, None)


def _extract_data_plan_repairs(
    plan_path: Path,
    barrier_lookup: dict[str, dict[str, Any]],
    network_nodes: dict[str, tuple[float, float]],
    benchmarks: dict[str, dict[str, Any]],
) -> tuple[float | None, tuple[TopRepair, ...]]:
    """Extract top repairs from data/plans/<slug>.json using verified cost benchmarks."""
    raw = json.loads(plan_path.read_text(encoding="utf-8"))
    steps = raw.get("weighted") or raw.get("unweighted") or []
    if not steps:
        return None, ()
    top_step = steps[-1]
    budget = float(top_step["budget"]) if top_step.get("budget") is not None else None

    result: list[TopRepair] = []
    for rank, rid in enumerate(top_step.get("repair_ids", ()), start=1):
        rid_str = str(rid)
        if rid_str.startswith("repair:map:"):
            bid = rid_str.removeprefix("repair:map:")
            rec = barrier_lookup.get(bid)
            if rec is None:
                raise KeyError(f"Barrier {bid} from {plan_path.name} not found in barrier dataset")
            b_type = BARRIER_TYPE_MAP.get(str(rec["label_type"]), str(rec["label_type"]))
            sev = int(rec["severity"]) if rec.get("severity") is not None else None
            tags = tuple(str(t) for t in rec.get("tags", ()))
            lon, lat = float(rec["lon"]), float(rec["lat"])
        elif rid_str.startswith("repair:osm:node/"):
            nid = rid_str.removeprefix("repair:osm:node/")
            pt = network_nodes.get(nid)
            if pt is None:
                raise KeyError(f"OSM node {nid} from {plan_path.name} not found in network")
            b_type = "missing_curb_ramp"
            sev = 4
            tags = ()
            lon, lat = pt
        else:
            raise ValueError(f"Unsupported repair id format: {rid_str}")

        kind = infer_repair_kind(b_type, sev, tags)
        entry = benchmarks[kind]
        result.append(
            TopRepair(
                rank=rank,
                repair_id=rid_str,
                barrier_type=b_type,
                repair_kind=kind,
                repair_label=str(entry["label"]),
                severity=sev,
                lon=round(lon, 6),
                lat=round(lat, 6),
                typical_cost_usd=float(entry["typical"]),
                low_cost_usd=float(entry["low"]),
                high_cost_usd=float(entry["high"]),
                tags=tags,
                cost_sources=benchmark_sources(entry),
            )
        )
    return budget, tuple(result)


def build_city_report(
    slug: str,
    repo_root: Path,
    generated_date: str | None = None,
) -> CityReport:
    """Assemble the complete one-page report model for a city slug."""
    if slug not in CITY_NAMES:
        raise ValueError(f"Unknown city slug: {slug}")

    benchmarks = load_cost_benchmarks(repo_root / "data" / "costs" / "repair_costs.json")
    barrier_lookup, _ = _load_barrier_lookup(repo_root / "data" / "barriers", slug)
    network_nodes, streets, destinations = _load_network_context(repo_root / "data" / "networks", slug)

    # The dots and their count are the ones the website shows, not every raw record.
    shown = repo_root / "apps" / "web" / "src" / "lib" / "city-barriers" / f"{slug}.json"
    barrier_coords = [
        (float(row["lng"]), float(row["lat"]))
        for row in json.loads(shown.read_text(encoding="utf-8"))
    ]

    public_plan = repo_root / "apps" / "web" / "public" / "plans" / f"{slug}.json"
    data_plan = repo_root / "data" / "plans" / f"{slug}.json"
    if public_plan.is_file():
        budget, top_repairs = _extract_public_plan_repairs(public_plan, benchmarks)
    elif data_plan.is_file():
        budget, top_repairs = _extract_data_plan_repairs(
            data_plan, barrier_lookup, network_nodes, benchmarks
        )
    else:
        raise FileNotFoundError(f"No saved plan found for city '{slug}'")

    total_typical = round(sum(r.typical_cost_usd for r in top_repairs), 2)
    total_low = round(sum(r.low_cost_usd for r in top_repairs), 2)
    total_high = round(sum(r.high_cost_usd for r in top_repairs), 2)
    sources = deduplicate_sources(top_repairs)

    bbox = _compute_bbox(top_repairs, barrier_coords, streets)
    clipped_streets = [
        line for line in streets if any(_in_bbox(p[0], p[1], bbox) for p in line)
    ]
    clipped_barriers = [pt for pt in barrier_coords if _in_bbox(pt[0], pt[1], bbox)]
    clipped_dests = [d for d in destinations if _in_bbox(d[0], d[1], bbox)]

    snapshot = MapSnapshotData(
        bbox=bbox,
        streets=_thin_sequence(clipped_streets, MAX_MAP_STREETS),
        barriers=_thin_sequence(clipped_barriers, MAX_MAP_BARRIERS),
        destinations=tuple(clipped_dests),
        repairs=top_repairs,
    )

    return CityReport(
        slug=slug,
        city_name=CITY_NAMES[slug],
        generated_date=generated_date or date.today().isoformat(),
        modeled=True,
        disclaimer=MODELED_DISCLAIMER,
        budget_usd=budget,
        total_typical_usd=total_typical,
        total_low_usd=total_low,
        total_high_usd=total_high,
        total_mapped_barriers=len(barrier_coords),
        top_repairs=top_repairs,
        cost_sources=sources,
        map_snapshot=snapshot,
    )
