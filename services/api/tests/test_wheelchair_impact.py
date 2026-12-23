from dataclasses import replace

import pytest
from accessforge_engine.contract import Destination, Origin
from accessforge_engine.synthetic import complementarity_case

from accessforge_api.bundled_network import load_bundled_network
from accessforge_api.planning_adapter import build_plan
from accessforge_api.planning_schemas import PlanningDataset


@pytest.mark.parametrize(
    ("population_available", "expected_residents", "expected_samples"),
    [(True, 17, None), (False, None, 2)],
)
def test_plan_counts_new_wheelchair_connections_once(
    population_available: bool,
    expected_residents: int | None,
    expected_samples: int | None,
) -> None:
    corridor = complementarity_case()
    network = replace(
        corridor,
        instance=replace(
            corridor.instance,
            origins=(Origin("first", "a", 10, "all"), Origin("second", "a", 7, "all")),
            destinations=(
                Destination("clinic", "c", "healthcare", 1),
                Destination("pharmacy", "c", "healthcare", 1),
                Destination("bus", "c", "transit", 1),
                Destination("already-reachable", "a", "transit", 1),
            ),
        ),
    )
    common = {
        "clinic_ids": frozenset({"clinic"}),
        "population_available": population_available,
    }

    plan = build_plan(
        network, PlanningDataset.city_dc, 20, 4, {}, chosen=("r0", "r1"), **common
    )
    base = build_plan(network, PlanningDataset.city_dc, 0, 4, {}, chosen=(), **common)

    impact = plan.plans[0].wheelchair_impact
    assert impact is not None
    assert impact.model_dump() == {
        "residents": expected_residents,
        "sample_origins": expected_samples,
        "clinics": 1,
        "transit_stops": 1,
    }
    baseline_impact = base.plans[0].wheelchair_impact
    assert baseline_impact is not None
    assert baseline_impact.clinics == baseline_impact.transit_stops == 0
    assert baseline_impact.residents == (0 if population_available else None)
    assert baseline_impact.sample_origins == (None if population_available else 0)


def test_bundled_clinic_metadata_excludes_other_healthcare() -> None:
    pilot = load_bundled_network("dc")
    assert pilot is not None
    healthcare = {
        d.id for d in pilot.network.instance.destinations if d.category == "healthcare"
    }
    assert pilot.clinic_ids
    assert pilot.clinic_ids < healthcare


def test_bundled_plan_uses_census_origins_for_residents() -> None:
    network = complementarity_case()

    plan = build_plan(
        network,
        PlanningDataset.city_dc,
        20,
        4,
        {},
        chosen=("r0", "r1"),
        clinic_ids=frozenset({"clinic"}),
        population_available=False,
        impact_origins=(Origin("census-block", "a", 42, "all"),),
    )

    impact = plan.plans[0].wheelchair_impact
    assert impact is not None
    assert impact.residents == 42
    assert impact.sample_origins is None
    assert impact.clinics == 1
    assert len(plan.network.origins) == 1
    assert plan.network.origins[0].id == "home"
