"""USD benchmarks from Antigravity [A5], commit 0eb39c4, and public ADA transition plans."""

import json
from collections.abc import Iterable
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


# What an obstacle is, from its volunteer tags. The first match wins.
_OBSTACLE_REPAIRS = (
    ("pole_relocation", {"pole"}),
    ("sign_relocation", {"sign", "litter/garbage", "trash/recycling can"}),
    ("sign_relocation", {"parked bike", "parked scooter/motorcycle"}),
    ("vegetation_trim", {"vegetation", "tree"}),
    ("trip_hazard_fix", {"height difference"}),
)


def _repair_kind(barrier: Barrier, tags: frozenset[str]) -> str:
    if barrier.type == "missing_curb_ramp":
        return "curb_ramp"
    if barrier.type == "obstruction":
        return next(
            (kind for kind, named in _OBSTACLE_REPAIRS if named & tags),
            "object_bypass",
        )
    # Grinding only takes down a lip in a slab that is otherwise sound.
    if (
        barrier.type != "no_sidewalk"
        and barrier.severity < PANEL_REPLACEMENT_MIN_SEVERITY
        and "height difference" in tags
        and "very broken" not in tags
    ):
        return "trip_hazard_fix"
    return "sidewalk_panel"


@lru_cache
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


def price_repair(barrier: Barrier, tags: Iterable[str] = ()) -> RepairPrice:
    """Price a barrier's repair from its type, severity and any volunteer tags."""
    low, typical, high, sources = _benchmark(_repair_kind(barrier, frozenset(tags)))
    return RepairPrice(
        Repair(f"repair:{barrier.id}", (barrier.id,), typical, low, high), sources
    )
