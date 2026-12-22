"""Modeled repair cost estimation for Project Sidewalk and AccessForge barriers."""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

DEFAULT_COSTS_PATH = Path(__file__).resolve().parents[2] / "data" / "costs" / "repair_costs.json"
MIN_SEVERITY = 1
MAX_SEVERITY = 5
CURB_RAMP_REPAIR_MIN_SEVERITY = 2
CURB_RAMP_REBUILD_MIN_SEVERITY = 3
PANEL_REPLACEMENT_MIN_SEVERITY = 4
REQUIRED_ADDITIONAL_TIERS: frozenset[str] = frozenset({"low", "high"})

CANONICAL_BARRIER_ALIASES: dict[str, str] = {
    "missing_curb_ramp": "NoCurbRamp",
    "surface_problem": "SurfaceProblem",
    "obstruction": "Obstacle",
    "no_sidewalk": "NoSidewalk",
    "steep_slope": "SurfaceProblem",
}


@dataclass(frozen=True)
class CostSource:
    """Verified public source for a cost tier."""

    tier: str
    name: str
    url: str


@dataclass(frozen=True)
class RepairCostEntry:
    """Unit cost benchmark for a single repair type with provenance."""

    repair_type: str
    label: str
    unit: str
    low: float
    typical: float
    high: float
    currency: str
    source_name: str
    source_url: str
    additional_sources: tuple[CostSource, ...]


@dataclass(frozen=True)
class BarrierCostEstimate:
    """Modeled low/typical/high repair cost for a barrier, preserving all tier sources."""

    barrier_type: str
    severity: int | None
    repair_type: str
    label: str
    unit: str
    low_usd: float
    typical_usd: float
    high_usd: float
    currency: str
    source_name: str
    source_url: str
    additional_sources: tuple[CostSource, ...]
    modeled: bool = True


def _validate_url(url: str, label: str) -> str:
    cleaned = url.strip()
    if not cleaned.startswith(("https://", "http://")):
        raise ValueError(f"Invalid source URL for {label}: {url!r}")
    return cleaned


def load_repair_costs(path: Path = DEFAULT_COSTS_PATH) -> dict[str, RepairCostEntry]:
    """Load and validate repair cost benchmarks from repair_costs.json."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or not isinstance(raw.get("items"), dict):
        raise ValueError(f"Invalid repair costs file structure: {path}")

    currency = str(raw.get("currency", "USD"))
    entries: dict[str, RepairCostEntry] = {}

    for repair_type, item in raw["items"].items():
        if not isinstance(item, dict):
            raise ValueError(f"Invalid cost item for {repair_type}")

        low = float(item["low"])
        typical = float(item["typical"])
        high = float(item["high"])
        if not (0 <= low <= typical <= high):
            raise ValueError(f"Invalid cost ordering for {repair_type}: {low}, {typical}, {high}")

        source_name = str(item.get("source_name", "")).strip()
        source_url = _validate_url(str(item.get("source_url", "")), f"{repair_type}.typical")
        if not source_name:
            raise ValueError(f"Cost item {repair_type} is missing required source_name")

        additional_list: list[CostSource] = []
        for src in item.get("additional_sources", ()):
            tier = str(src.get("tier", "")).strip()
            name = str(src.get("name", "")).strip()
            url = _validate_url(str(src.get("url", "")), f"{repair_type}.{tier}")
            if not tier or not name:
                raise ValueError(f"Incomplete additional source for {repair_type}")
            additional_list.append(CostSource(tier=tier, name=name, url=url))

        covered_tiers = {src.tier for src in additional_list}
        missing_tiers = REQUIRED_ADDITIONAL_TIERS - covered_tiers
        if missing_tiers:
            raise ValueError(
                f"Cost item {repair_type} is missing sources for tiers: {', '.join(sorted(missing_tiers))}"
            )

        entries[repair_type] = RepairCostEntry(
            repair_type=repair_type,
            label=str(item["label"]),
            unit=str(item["unit"]),
            low=low,
            typical=typical,
            high=high,
            currency=currency,
            source_name=source_name,
            source_url=source_url,
            additional_sources=tuple(additional_list),
        )

    return entries


def map_barrier_to_repair_type(barrier_type: str, severity: int | None = None) -> str | None:
    """Map a barrier type and optional severity (1-5) to a repair type, or None if not a barrier."""
    if not barrier_type or not isinstance(barrier_type, str):
        raise ValueError("barrier_type must be a non-empty string")
    if severity is not None and not (MIN_SEVERITY <= severity <= MAX_SEVERITY):
        raise ValueError(f"severity must be between {MIN_SEVERITY} and {MAX_SEVERITY}, got {severity}")

    raw_name = barrier_type.strip()
    normalized = CANONICAL_BARRIER_ALIASES.get(raw_name, raw_name)

    if normalized == "NoCurbRamp":
        return "curb_ramp"
    if normalized == "CurbRamp":
        # An existing CurbRamp with no severity or severity 1 is passable, not a barrier.
        if severity is None or severity < CURB_RAMP_REPAIR_MIN_SEVERITY:
            return None
        if severity >= CURB_RAMP_REBUILD_MIN_SEVERITY:
            return "curb_ramp"
        return "trip_hazard_fix"
    if normalized == "NoSidewalk":
        return "sidewalk_panel"
    if normalized in {"SurfaceProblem", "Obstacle", "Other", "Occlusion", "Crosswalk", "Signal"}:
        if severity is not None and severity >= PANEL_REPLACEMENT_MIN_SEVERITY:
            return "sidewalk_panel"
        return "trip_hazard_fix"

    if severity is not None and severity >= PANEL_REPLACEMENT_MIN_SEVERITY:
        return "sidewalk_panel"
    return "trip_hazard_fix"


def estimate_barrier_cost(
    barrier_type: str,
    severity: int | None = None,
    costs: Mapping[str, RepairCostEntry] | None = None,
) -> BarrierCostEstimate | None:
    """Estimate modeled low, typical, and high repair cost for a single barrier.

    Returns None when the feature is not a repairable barrier (e.g. a passable CurbRamp).
    """
    cost_table = costs if costs is not None else load_repair_costs()
    repair_type = map_barrier_to_repair_type(barrier_type, severity)
    if repair_type is None:
        return None
    if repair_type not in cost_table:
        raise KeyError(f"Repair type {repair_type!r} not found in repair_costs.json")

    entry = cost_table[repair_type]
    return BarrierCostEstimate(
        barrier_type=barrier_type,
        severity=severity,
        repair_type=entry.repair_type,
        label=entry.label,
        unit=entry.unit,
        low_usd=entry.low,
        typical_usd=entry.typical,
        high_usd=entry.high,
        currency=entry.currency,
        source_name=entry.source_name,
        source_url=entry.source_url,
        additional_sources=entry.additional_sources,
        modeled=True,
    )


def estimate_feature_collection_costs(
    feature_collection: Mapping[str, Any],
    costs: Mapping[str, RepairCostEntry] | None = None,
) -> dict[str, Any]:
    """Aggregate modeled repair costs for a GeoJSON FeatureCollection of barriers.

    Excludes validator-rejected features (`correct is False`) and non-barrier features
    (such as passable existing `CurbRamp` labels), and preserves all low/typical/high sources.
    """
    cost_table = costs if costs is not None else load_repair_costs()
    features = feature_collection.get("features", [])
    if not isinstance(features, list):
        raise ValueError("Expected 'features' list in FeatureCollection")

    total_low = 0.0
    total_typical = 0.0
    total_high = 0.0
    priced_count = 0
    skipped_rejected = 0
    skipped_non_barrier = 0
    by_repair_type: dict[str, int] = {}
    sources_by_key: dict[tuple[str, str], str] = {}

    for feature in features:
        props = feature.get("properties", {})
        if props.get("correct") is False:
            skipped_rejected += 1
            continue

        barrier_type = str(props.get("label_type") or props.get("barrier_type") or "Other")
        raw_severity = props.get("severity")
        severity = int(raw_severity) if raw_severity is not None else None

        estimate = estimate_barrier_cost(barrier_type, severity, costs=cost_table)
        if estimate is None:
            skipped_non_barrier += 1
            continue

        priced_count += 1
        total_low += estimate.low_usd
        total_typical += estimate.typical_usd
        total_high += estimate.high_usd
        by_repair_type[estimate.repair_type] = by_repair_type.get(estimate.repair_type, 0) + 1
        sources_by_key[("typical", estimate.source_url)] = estimate.source_name
        for extra in estimate.additional_sources:
            sources_by_key[(extra.tier, extra.url)] = extra.name

    return {
        "modeled": True,
        "currency": "USD",
        "barrier_count": priced_count,
        "skipped_rejected": skipped_rejected,
        "skipped_non_barrier": skipped_non_barrier,
        "low_usd": round(total_low, 2),
        "typical_usd": round(total_typical, 2),
        "high_usd": round(total_high, 2),
        "by_repair_type": by_repair_type,
        "sources": [
            {"tier": tier, "name": name, "url": url}
            for (tier, url), name in sorted(sources_by_key.items())
        ],
    }
