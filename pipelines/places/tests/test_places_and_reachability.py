"""Tests for OSM places fetcher and modeled step-free reachability counting."""

from __future__ import annotations

import json
import unittest
from datetime import datetime, timezone
from pathlib import Path

from pipelines.places.fetch_places import (
    CITY_PLACES_CONFIGS,
    DEFAULT_OUTPUT_DIR,
    LICENSE_SPDX,
    SOURCE_KEY,
    build_places_payload,
    classify_place_tags,
    extract_places,
)
from pipelines.places.reachability import (
    BarrierPoint,
    PlacePoint,
    count_step_free_reachability,
)

SAMPLE_ELEMENTS = [
    {
        "type": "node",
        "id": 101,
        "lat": 38.89861234,
        "lon": -77.02471234,
        "tags": {"amenity": "library", "name": "MLK Library"},
    },
    {
        "type": "way",
        "id": 202,
        "center": {"lat": 38.9012, "lon": -77.0506},
        "tags": {"amenity": "hospital", "name": "GWU Hospital"},
    },
    {
        "type": "node",
        "id": 303,
        "lat": 38.8997,
        "lon": -77.0481,
        "tags": {"amenity": "school", "name": "School Without Walls"},
    },
    {
        "type": "node",
        "id": 404,
        "lat": 38.8970,
        "lon": -77.0060,
        "tags": {"highway": "bus_stop", "name": "Union Station Bus Bay"},
    },
    {
        "type": "node",
        "id": 505,
        "lat": 38.9000,
        "lon": -77.0300,
        "tags": {"amenity": "cafe", "name": "Ignored Cafe"},
    },
    {
        "type": "node",
        "id": 606,
        "lat": 38.9900,
        "lon": -77.0900,
        "tags": {"amenity": "library", "name": "Outside BBox Library"},
    },
]


class TestPlacesAndReachability(unittest.TestCase):
    def test_classify_place_tags_handles_all_four_categories(self) -> None:
        self.assertEqual(classify_place_tags({"amenity": "clinic"}), "clinic")
        self.assertEqual(classify_place_tags({"healthcare": "hospital"}), "clinic")
        self.assertEqual(classify_place_tags({"amenity": "school"}), "school")
        self.assertEqual(classify_place_tags({"amenity": "library"}), "library")
        self.assertEqual(classify_place_tags({"highway": "bus_stop"}), "transit_stop")
        self.assertEqual(classify_place_tags({"railway": "station"}), "transit_stop")
        self.assertIsNone(classify_place_tags({"amenity": "cafe"}))

    def test_extract_and_build_places_payload_keeps_osm_id_and_odbl_license(self) -> None:
        config = CITY_PLACES_CONFIGS["dc"]
        places = extract_places(SAMPLE_ELEMENTS, config.bbox)
        payload = build_places_payload(
            config,
            places,
            retrieved_at=datetime(2026, 12, 21, 19, 0, tzinfo=timezone.utc),
        )

        self.assertEqual(payload["city"], "dc")
        self.assertEqual(payload["source"], SOURCE_KEY)
        self.assertEqual(payload["license"], LICENSE_SPDX)
        self.assertEqual(payload["count"], 4)
        self.assertEqual(
            payload["counts_by_category"],
            {"clinic": 1, "library": 1, "school": 1, "transit_stop": 1},
        )
        first = payload["places"][0]
        self.assertEqual(first["osm_id"], 101)
        self.assertEqual(first["lat"], 38.898612)
        self.assertEqual(first["lon"], -77.024712)
        self.assertEqual(first["license"], LICENSE_SPDX)

    def test_reachability_counts_step_free_places_before_and_after_repairs(self) -> None:
        origin = (38.9000, -77.0300)
        places = (
            # 1) Direct clear path north (~220m) -> reachable before and after
            PlacePoint("node/1", "library", "North Library", 38.9020, -77.0300),
            # 2) Path east (~350m) blocked by b-east -> becomes reachable after repairing b-east
            PlacePoint("node/2", "clinic", "East Clinic", 38.9000, -77.0260),
            # 3) Path south (~330m) blocked by b-south-1 AND b-south-2 -> stays blocked if only 1 fixed
            PlacePoint("node/3", "school", "South School", 38.8970, -77.0300),
            # 4) Far away (> 1200m) -> out of range before and after
            PlacePoint("node/4", "transit_stop", "Far Stop", 38.9200, -77.0300),
        )
        barriers = (
            BarrierPoint("b-east", "missing_curb_ramp", 4, 38.9000, -77.0280),
            BarrierPoint("b-south-1", "steep_slope", 4, 38.8990, -77.0300),
            BarrierPoint("b-south-2", "obstruction", 3, 38.8980, -77.0300),
            # Low-severity surface problem (sev 1) does not block step-free travel
            BarrierPoint("b-minor", "surface_problem", 1, 38.9010, -77.0300),
        )

        # Repairing b-east and only one of the two south barriers unblocks only East Clinic.
        report = count_step_free_reachability(
            city="dc",
            origin=origin,
            places=places,
            barriers=barriers,
            repaired_barrier_ids=["b-east", "b-south-1"],
        )
        self.assertTrue(report.modeled)
        self.assertEqual(report.total_places, 4)
        self.assertEqual(report.within_range_places, 3)
        self.assertEqual(report.reachable_before, 1)
        self.assertEqual(report.reachable_after, 2)
        self.assertEqual(report.newly_reachable, 1)
        self.assertEqual(report.newly_reachable_place_ids, ("node/2",))
        self.assertEqual(report.by_category_before, {"library": 1})
        self.assertEqual(report.by_category_after, {"clinic": 1, "library": 1})

        # Repairing b-south-2 as well unblocks South School too.
        full_report = count_step_free_reachability(
            city="dc",
            origin=origin,
            places=places,
            barriers=barriers,
            repaired_barrier_ids=["b-east", "b-south-1", "b-south-2"],
        )
        self.assertEqual(full_report.reachable_before, 1)
        self.assertEqual(full_report.reachable_after, 3)
        self.assertEqual(full_report.newly_reachable, 2)

    def test_saved_city_place_files_exist_and_carry_osm_id_and_license(self) -> None:
        for slug, config in CITY_PLACES_CONFIGS.items():
            path = DEFAULT_OUTPUT_DIR / f"{slug}.json"
            self.assertTrue(path.exists(), f"Missing places file: {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(data["city"], slug)
            self.assertEqual(data["license"], LICENSE_SPDX)
            self.assertGreater(data["count"], 0)
            self.assertEqual(data["count"], len(data["places"]))
            for place in data["places"]:
                self.assertIsInstance(place["osm_id"], int)
                self.assertEqual(place["license"], LICENSE_SPDX)
                self.assertEqual(place["source"], SOURCE_KEY)
                self.assertIn(place["category"], {"clinic", "school", "library", "transit_stop"})
                self.assertTrue(config.bbox.contains(place["lon"], place["lat"]))


if __name__ == "__main__":
    unittest.main()
