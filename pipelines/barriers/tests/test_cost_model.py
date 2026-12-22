"""Unit tests for the barrier repair cost model."""

from __future__ import annotations

import json
import unittest
from pathlib import Path

from pipelines.barriers.cost_model import (
    DEFAULT_COSTS_PATH,
    estimate_barrier_cost,
    estimate_feature_collection_costs,
    load_repair_costs,
    map_barrier_to_repair_type,
)


class TestCostModel(unittest.TestCase):
    def setUp(self) -> None:
        self.costs = load_repair_costs(DEFAULT_COSTS_PATH)

    def test_load_repair_costs_preserves_sources_and_ordering(self) -> None:
        self.assertEqual(set(self.costs.keys()), {"curb_ramp", "sidewalk_panel", "trip_hazard_fix"})
        for entry in self.costs.values():
            self.assertLessEqual(entry.low, entry.typical)
            self.assertLessEqual(entry.typical, entry.high)
            self.assertTrue(entry.source_name)
            self.assertTrue(entry.source_url.startswith("https://"))

    def test_map_barrier_to_repair_type_by_type_and_severity(self) -> None:
        self.assertEqual(map_barrier_to_repair_type("NoCurbRamp", 1), "curb_ramp")
        self.assertEqual(map_barrier_to_repair_type("NoCurbRamp", None), "curb_ramp")
        self.assertEqual(map_barrier_to_repair_type("missing_curb_ramp", 3), "curb_ramp")
        self.assertIsNone(map_barrier_to_repair_type("CurbRamp", None))
        self.assertIsNone(map_barrier_to_repair_type("CurbRamp", 1))
        self.assertEqual(map_barrier_to_repair_type("CurbRamp", 4), "curb_ramp")
        self.assertEqual(map_barrier_to_repair_type("CurbRamp", 2), "trip_hazard_fix")
        self.assertEqual(map_barrier_to_repair_type("SurfaceProblem", 2), "trip_hazard_fix")
        self.assertEqual(map_barrier_to_repair_type("SurfaceProblem", 4), "sidewalk_panel")
        self.assertEqual(map_barrier_to_repair_type("surface_problem", 4), "sidewalk_panel")
        self.assertEqual(map_barrier_to_repair_type("NoSidewalk", 3), "sidewalk_panel")
        self.assertEqual(map_barrier_to_repair_type("Obstacle", 3), "trip_hazard_fix")
        self.assertEqual(map_barrier_to_repair_type("Obstacle", 5), "sidewalk_panel")

    def test_map_barrier_rejects_invalid_severity(self) -> None:
        with self.assertRaises(ValueError):
            map_barrier_to_repair_type("SurfaceProblem", 0)
        with self.assertRaises(ValueError):
            map_barrier_to_repair_type("SurfaceProblem", 6)

    def test_estimate_barrier_cost_returns_verified_values_and_source(self) -> None:
        self.assertIsNone(estimate_barrier_cost("CurbRamp", 1, costs=self.costs))
        estimate = estimate_barrier_cost("NoCurbRamp", 5, costs=self.costs)
        assert estimate is not None
        self.assertTrue(estimate.modeled)
        self.assertEqual(estimate.repair_type, "curb_ramp")
        self.assertEqual(estimate.low_usd, 2200.0)
        self.assertEqual(estimate.typical_usd, 4436.0)
        self.assertEqual(estimate.high_usd, 25000.0)
        self.assertIn("San Diego", estimate.source_name)
        self.assertTrue(estimate.source_url.startswith("https://"))
        self.assertGreaterEqual(len(estimate.additional_sources), 2)

    def test_estimate_feature_collection_costs_on_dc_barriers(self) -> None:
        dc_path = Path(__file__).resolve().parents[3] / "data" / "barriers" / "dc_barriers.geojson"
        collection = json.loads(dc_path.read_text(encoding="utf-8"))
        summary = estimate_feature_collection_costs(collection, costs=self.costs)

        self.assertTrue(summary["modeled"])
        self.assertGreater(summary["barrier_count"], 0)
        self.assertEqual(
            summary["barrier_count"] + summary["skipped_non_barrier"] + summary["skipped_rejected"],
            len(collection["features"]),
        )
        self.assertLessEqual(summary["low_usd"], summary["typical_usd"])
        self.assertLessEqual(summary["typical_usd"], summary["high_usd"])
        tiers = {src["tier"] for src in summary["sources"]}
        self.assertEqual(tiers, {"low", "typical", "high"})
        for src in summary["sources"]:
            self.assertTrue(src["name"])
            self.assertTrue(src["url"].startswith("https://"))

    def test_estimate_feature_collection_skips_passable_ramps_and_rejected(self) -> None:
        sample = {
            "type": "FeatureCollection",
            "features": [
                {"type": "Feature", "properties": {"label_type": "CurbRamp", "severity": 1}},
                {"type": "Feature", "properties": {"label_type": "Obstacle", "severity": 3, "correct": False}},
                {"type": "Feature", "properties": {"label_type": "NoCurbRamp", "severity": 4}},
            ],
        }
        summary = estimate_feature_collection_costs(sample, costs=self.costs)
        self.assertEqual(summary["barrier_count"], 1)
        self.assertEqual(summary["skipped_non_barrier"], 1)
        self.assertEqual(summary["skipped_rejected"], 1)


if __name__ == "__main__":
    unittest.main()
