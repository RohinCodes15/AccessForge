import json
from pathlib import Path

import pytest

from accessforge_api.bundled_network import bundled_choice, load_bundled_network
from accessforge_api.mapped_barriers import with_mapped_barriers
from accessforge_api.planning_adapter import if_the_map_is_right
from accessforge_api.routing_core import NodeRouteQuery, compare_node_routes


def test_chicago_clinic_story_matches_planned_repair_routes() -> None:
    root = Path(__file__).resolve().parents[3]
    story = json.loads(
        (root / "apps/web/src/components/home/chicago-trip.json").read_text()
    )
    bundled = load_bundled_network("chicago")
    assert bundled is not None
    pilot = with_mapped_barriers(bundled, "chicago")
    assert pilot.impact_origins is not None
    assert any(
        origin.id == story["originBlock"]
        and origin.node_id == story["originNode"]
        and origin.weight > 0
        for origin in pilot.impact_origins
    )
    assert story["clinicId"] in pilot.clinic_ids
    assert pilot.destination_names[story["clinicId"]] == story["clinic"]
    assert any(
        destination.id == story["clinicId"] and destination.node_id == story["clinicNode"]
        for destination in pilot.network.instance.destinations
    )
    instance = if_the_map_is_right(pilot.network.instance)
    query = NodeRouteQuery(story["originNode"], story["clinicNode"], "wheelchair")
    repairs = bundled_choice("chicago", story["budget"], True)
    capped = compare_node_routes(instance, query, repairs, limit_to_profile_threshold=True)
    assert capped.current.reason == "barrier"
    assert capped.after_repairs.status == "accessible"
    assert capped.threshold_m == story["limitMeters"]
    routes = compare_node_routes(instance, query, repairs)
    for key, route in (("before", routes.current), ("after", routes.after_repairs)):
        assert route.distance_m == pytest.approx(story[f"{key}Meters"], abs=0.005)
        assert [list(pilot.coordinates[node]) for node in route.node_ids] == story[key]
