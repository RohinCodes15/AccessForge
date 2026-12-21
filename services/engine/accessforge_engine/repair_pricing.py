"""USD benchmarks from Antigravity [A5], commit 0eb39c4."""

import json
from dataclasses import dataclass
from functools import lru_cache
from importlib.resources import files

from .contract import Barrier, Repair


@dataclass(frozen=True)
class CostSource:
    tier: str
    name: str
    url: str


@dataclass(frozen=True)
class RepairPrice:
    repair: Repair
    sources: tuple[CostSource, ...]


PANEL_REPLACEMENT_MIN_SEVERITY = 4  # Antigravity's threshold for panel replacement.


@lru_cache(maxsize=3)
def _benchmark(kind: str) -> tuple[float, float, float, tuple[CostSource, ...]]:
    table = json.loads(
        files(__package__).joinpath("repair_costs.json").read_text(encoding="utf-8")
    )
    if table["currency"] != "USD":
        raise ValueError("Expected USD repair benchmarks")
    entry = table["items"][kind]
    sources = (
        CostSource("typical", entry["source_name"], entry["source_url"]),
        *(CostSource(**source) for source in entry["additional_sources"]),
    )
    return entry["low"], entry["typical"], entry["high"], sources


def price_repair(barrier: Barrier) -> RepairPrice:
    """Map the local barrier types to the corresponding Antigravity repair rules."""
    if barrier.type == "missing_curb_ramp":
        kind = "curb_ramp"
    elif (
        barrier.type == "no_sidewalk"
        or barrier.severity >= PANEL_REPLACEMENT_MIN_SEVERITY
    ):
        kind = "sidewalk_panel"
    else:
        kind = "trip_hazard_fix"
    low, typical, high, sources = _benchmark(kind)
    return RepairPrice(
        Repair(f"repair:{barrier.id}", (barrier.id,), typical, low, high), sources
    )
