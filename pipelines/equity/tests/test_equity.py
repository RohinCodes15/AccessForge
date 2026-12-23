"""Unit tests for Census ACS tract equity parsing and barrier equity scoring."""

from __future__ import annotations

import json
import unittest

from pipelines.equity.build_equity import (
    ALL_CITY_SLUGS,
    DEFAULT_BARRIERS_DIR,
    DEFAULT_OUTPUT_DIR,
    BarrierPoint,
    TractEquity,
    TractGeometry,
    assign_tract_geoid,
    compute_barrier_equity_score,
    compute_tract_need,
    load_city_barriers,
    parse_acs_tract_data,
    score_city_barriers,
)


class TestEquityModel(unittest.TestCase):
    def test_compute_tract_need_rewards_lower_income_and_higher_disability(self) -> None:
        high_need = compute_tract_need(30_000.0, 0.28)
        low_need = compute_tract_need(145_000.0, 0.06)
        fallback = compute_tract_need(None, None)

        self.assertGreater(high_need, low_need)
        self.assertGreaterEqual(high_need, 0.0)
        self.assertLessEqual(high_need, 1.0)
        self.assertEqual(fallback, 0.5)

    def test_compute_barrier_equity_score_increases_with_need_and_proximity(self) -> None:
        urgent = compute_barrier_equity_score(0.9, nearest_clinic_m=80.0, nearest_transit_m=50.0)
        distant = compute_barrier_equity_score(0.9, nearest_clinic_m=2500.0, nearest_transit_m=2000.0)
        low_need = compute_barrier_equity_score(0.1, nearest_clinic_m=80.0, nearest_transit_m=50.0)

        self.assertGreater(urgent, distant)
        self.assertGreater(urgent, low_need)
        self.assertLessEqual(urgent, 1.0)
        self.assertGreaterEqual(low_need, 0.0)

    def test_parse_acs_tract_data_computes_income_and_disability_share(self) -> None:
        tract = TractGeometry(
            geoid="11001005501",
            name="55.01",
            intpt_lat=38.90,
            intpt_lon=-77.03,
            rings=(),
        )
        income_rows = [{"GEOID": "11001005501", "NAME": "Census Tract 55.01", "B19049_001E": 50000}]
        disability_rows = [
            {
                "GEOID": "11001005501",
                "NAME": "Census Tract 55.01",
                "B18101_001E": 1000,
                "B18101_calc_numDE": 200,
                "B18101_calc_pctDE": 20.0,
            }
        ]
        release, parsed = parse_acs_tract_data(income_rows, disability_rows, [tract])
        self.assertIn("ACS 5-Year", release)
        entry = parsed["11001005501"]
        self.assertEqual(entry.median_household_income_usd, 50000.0)
        self.assertEqual(entry.population, 1000)
        self.assertEqual(entry.disability_count, 200)
        self.assertEqual(entry.disability_share, 0.2)
        self.assertGreater(entry.need_score, 0.5)

    def test_assign_tract_geoid_and_score_city_barriers(self) -> None:
        square_ring = (
            (-77.04, 38.89),
            (-77.02, 38.89),
            (-77.02, 38.91),
            (-77.04, 38.91),
            (-77.04, 38.89),
        )
        tract = TractGeometry("11001000100", "1", 38.90, -77.03, (square_ring,))
        self.assertEqual(assign_tract_geoid(38.90, -77.03, [tract]), "11001000100")

        equity_map = {
            "11001000100": TractEquity("11001000100", "1", 40_000.0, 2000, 400, 0.2, 0.74)
        }
        barriers = [
            BarrierPoint("b1", 38.90, -77.03),
            BarrierPoint("b2", 38.905, -77.035),
        ]
        clinics = [(38.90, -77.0305)]
        transit = [(38.9002, -77.03)]

        scored = score_city_barriers(barriers, [tract], equity_map, clinics, transit)
        self.assertEqual(len(scored), 2)
        self.assertEqual(scored[0].tract_geoid, "11001000100")
        self.assertGreater(scored[0].equity_score, scored[1].equity_score)

    def test_all_nine_saved_equity_files_are_complete_and_valid(self) -> None:
        for slug in ALL_CITY_SLUGS:
            path = DEFAULT_OUTPUT_DIR / f"{slug}.json"
            self.assertTrue(path.exists(), f"Missing equity file: {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(data["city"], slug)
            self.assertTrue(data["modeled"])
            self.assertGreater(data["tract_count"], 0)
            self.assertEqual(data["tract_count"], len(data["tracts"]))

            expected_barriers = load_city_barriers(slug, DEFAULT_BARRIERS_DIR)
            self.assertEqual(data["barrier_count"], len(expected_barriers))
            self.assertEqual(len(data["barriers"]), len(expected_barriers))

            for tract in data["tracts"]:
                self.assertTrue(tract["geoid"])
                self.assertGreaterEqual(tract["need_score"], 0.0)
                self.assertLessEqual(tract["need_score"], 1.0)
                if tract["disability_share"] is not None:
                    self.assertGreaterEqual(tract["disability_share"], 0.0)
                    self.assertLessEqual(tract["disability_share"], 1.0)

            for b in data["barriers"]:
                self.assertTrue(b["id"])
                self.assertGreaterEqual(b["equity_score"], 0.0)
                self.assertLessEqual(b["equity_score"], 1.0)


if __name__ == "__main__":
    unittest.main()
