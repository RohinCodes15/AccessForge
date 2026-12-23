"""Which barriers of a city's map reach its plans, and the plans worked out from them."""

import json
from dataclasses import replace
from pathlib import Path

import pytest
from test_bundled_cities import CITIES

from accessforge_api import mapped_barriers, pilot_plans
from accessforge_api.bundled_network import (
    bundled_choice,
    load_bundled_network,
)
from accessforge_api.mapped_barriers import with_mapped_barriers
from accessforge_api.planning_schemas import PlanningDataset

BUDGET = 10_000.0


def _feature(key: int, at: tuple[float, float], **properties: object) -> dict:
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": at},
        "properties": {
            "label_id": key,
            "label_type": "Obstacle",
            "severity": 3,
            "correct": None,
            **properties,
        },
    }


def test_only_severe_barriers_near_a_street_block_a_plan(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pilot = load_bundled_network("teaneck")
    assert pilot is not None
    edge = pilot.network.instance.edges[0]
    street = json.loads(pilot.edge_geojson[edge.id])["coordinates"]
    middle = tuple(sum(axis) / 2 for axis in zip(*street[:2], strict=True))
    features = [
        _feature(1, middle),
        _feature(2, middle, severity=2),
        _feature(3, middle, severity=None, label_type="NoSidewalk"),
        _feature(4, middle, label_type="CurbRamp"),
        _feature(5, middle, correct=False),
        _feature(6, (middle[0], middle[1] + 1)),
        _feature(7, middle, tags=["construction"]),
        _feature(8, middle, tags=["parked car"]),
        _feature(9, middle, label_type="SurfaceProblem", tags=["grass", "construction"]),
    ]
    (tmp_path / "teaneck.json").write_text(
        json.dumps({"type": "FeatureCollection", "features": features})
    )
    monkeypatch.setattr(mapped_barriers, "DEFAULT_BARRIERS_DIR", tmp_path)

    mapped = with_mapped_barriers(
        replace(pilot, priority_repair_ids=frozenset()), "teaneck"
    )

    (barrier,) = (
        b for b in mapped.network.instance.barriers if b.id.startswith("map:")
    )
    assert (barrier.id, barrier.edge_id, barrier.type) == (
        "map:1",
        edge.id,
        "obstruction",
    )
    assert barrier.presence_prob < 1, "nobody checked it on site"
    assert mapped.cost_sources["repair:map:1"]


@pytest.mark.parametrize("slug", CITIES)
def test_bundled_city_recommends_repairs_worked_out_on_its_current_network(
    slug: str,
) -> None:
    dataset = PlanningDataset(f"city:{slug}")

    plan = pilot_plans.pilot_plan(BUDGET, dataset=dataset)

    (best,) = plan.plans
    assert best.selected_repair_ids and best.delta_a > 0
    assert best.total_cost <= BUDGET
    # Fails when the barriers, network or engine changed: run scripts/plan_bundled_cities.py.
    saved = json.loads(Path(f"../../data/plans/{slug}.json").read_text())
    assert saved["snapshot_id"] == plan.snapshot_id
    costs = {repair.id: repair.cost for repair in plan.network.repairs}
    for kind in ("weighted", "unweighted"):
        for step in saved[kind]:
            assert sum(costs[key] for key in step["repair_ids"]) <= step["budget"]


def test_bundled_choice_is_the_plan_of_the_largest_budget_within_reach() -> None:
    steps = json.loads(Path("../../data/plans/teaneck.json").read_text())["weighted"]

    assert bundled_choice("teaneck", steps[0]["budget"] - 1, True) == ()
    assert bundled_choice("teaneck", steps[1]["budget"] - 1, True) == tuple(
        steps[0]["repair_ids"]
    )
    assert bundled_choice("teaneck", BUDGET * 10, True) == tuple(
        steps[-1]["repair_ids"]
    )
