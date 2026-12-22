"""Tests validating judge scenario files against real featured demo places."""

from __future__ import annotations

import json
import unittest
from pathlib import Path

from pipelines.barriers.validate import CITY_BOUNDING_BOXES

REPO_ROOT = Path(__file__).resolve().parents[3]
SCENARIOS_DIR = REPO_ROOT / "data" / "scenarios"
DEMO_PLACES_PATH = REPO_ROOT / "apps" / "web" / "src" / "lib" / "demo-places.json"
DEMO_PLACE_KEYS = {
    "dc": "washington_dc",
    "seattle": "seattle",
    "fremont": "fremont",
}


class TestJudgeScenarios(unittest.TestCase):
    def test_all_city_scenarios_use_real_featured_places_and_valid_budgets(self) -> None:
        demo_places = json.loads(DEMO_PLACES_PATH.read_text(encoding="utf-8"))["cities"]

        for slug, places_key in DEMO_PLACE_KEYS.items():
            path = SCENARIOS_DIR / f"{slug}.json"
            self.assertTrue(path.exists(), f"Missing scenario file: {path}")
            scenario = json.loads(path.read_text(encoding="utf-8"))

            self.assertEqual(scenario["city"], slug)
            self.assertTrue(scenario["modeled"])
            self.assertGreater(scenario["yearly_budget_usd"], 0)
            self.assertEqual(scenario["currency"], "USD")

            why = str(scenario["why_it_matters"]).strip()
            self.assertTrue(why.endswith("."))
            # Single sentence check (no mid-string sentence breaks).
            self.assertNotIn(". ", why)

            places_by_name = {p["name"]: p for p in demo_places[places_key]["places"]}
            bbox = CITY_BOUNDING_BOXES[slug]

            routes = scenario["routes"]
            self.assertEqual(len(routes), 2, f"{slug} must define exactly two routes")
            for route in routes:
                start = route["start"]
                end = route["end"]
                self.assertNotEqual(start["name"], end["name"])
                for endpoint in (start, end):
                    self.assertIn(endpoint["name"], places_by_name)
                    expected = places_by_name[endpoint["name"]]
                    self.assertEqual(endpoint["latitude"], expected["latitude"])
                    self.assertEqual(endpoint["longitude"], expected["longitude"])
                    self.assertEqual(endpoint["address"], expected["address"])
                    self.assertEqual(endpoint["category"], expected["category"])
                    self.assertTrue(bbox.contains(endpoint["longitude"], endpoint["latitude"]))


if __name__ == "__main__":
    unittest.main()
