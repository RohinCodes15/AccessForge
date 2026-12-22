"""Tests for the six new Project Sidewalk cities, focus areas, and citywide stats."""

from __future__ import annotations

import json
import math
import unittest
from datetime import datetime, timezone
from pathlib import Path

from pipelines.barriers.import_cities import (
    DEFAULT_BARRIERS_DIR,
    DEFAULT_FOCUS_AREAS_PATH,
    DEFAULT_STATS_PATH,
    DEDUP_RADIUS_METERS,
    GRID_CELL_DEGREES,
    LICENSE_SPDX,
    SOURCE_KEY,
    CityFocusArea,
    haversine_meters,
    load_focus_areas,
    normalize_city_barriers,
)

EXPECTED_NEW_CITIES = ("chicago", "st-louis", "columbus", "paterson", "pittsburgh", "teaneck")
KNOWN_BARRIER_TYPES = frozenset(
    {"missing_curb_ramp", "surface_problem", "obstruction", "no_sidewalk", "steep_slope"}
)
MIN_BARRIERS_PER_CITY = 500


class TestNewProjectSidewalkCities(unittest.TestCase):
    def test_focus_areas_defines_six_2km_boxes_and_documents_richmond_swap(self) -> None:
        raw = json.loads(DEFAULT_FOCUS_AREAS_PATH.read_text(encoding="utf-8"))
        cities = load_focus_areas(DEFAULT_FOCUS_AREAS_PATH)
        self.assertEqual(tuple(c.slug for c in cities), EXPECTED_NEW_CITIES)
        self.assertEqual(raw["license"], LICENSE_SPDX)
        swapped = {item["slug"] for item in raw.get("swapped_out", [])}
        self.assertIn("richmond", swapped)

        for city in cities:
            mid_lat = (city.min_lat + city.max_lat) / 2.0
            mid_lng = (city.min_lng + city.max_lng) / 2.0
            width_m = haversine_meters(mid_lat, city.min_lng, mid_lat, city.max_lng)
            height_m = haversine_meters(city.min_lat, mid_lng, city.max_lat, mid_lng)
            self.assertAlmostEqual(width_m / 1000.0, 2.0, delta=0.25)
            self.assertAlmostEqual(height_m / 1000.0, 2.0, delta=0.25)

    def test_normalize_city_barriers_filters_rounds_and_deduplicates(self) -> None:
        city = CityFocusArea(
            slug="chicago",
            name="Chicago, IL",
            base_url="https://sidewalk-chicago.cs.washington.edu",
            min_lng=-87.686,
            min_lat=41.860,
            max_lng=-87.662,
            max_lat=41.878,
        )
        sample = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-87.674123456, 41.869123456]},
                    "properties": {
                        "label_id": 10,
                        "label_type": "NoCurbRamp",
                        "severity": 4,
                        "correct": True,
                        "time_created": "2024-05-01T12:00:00Z",
                        "user_id": "secret-user",
                        "pano_id": "unused-pano",
                    },
                },
                {
                    # Within 5m duplicate of label 10
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-87.67413, 41.86913]},
                    "properties": {
                        "label_id": 11,
                        "label_type": "Obstacle",
                        "severity": 2,
                        "correct": None,
                        "time_created": "2024-05-02T12:00:00Z",
                    },
                },
                {
                    # CurbRamp with severity 2 should be dropped
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-87.670, 41.870]},
                    "properties": {
                        "label_id": 12,
                        "label_type": "CurbRamp",
                        "severity": 2,
                        "correct": True,
                        "time_created": "2024-05-03T12:00:00Z",
                    },
                },
                {
                    # CurbRamp with severity 4 should be kept as missing_curb_ramp
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-87.671, 41.871]},
                    "properties": {
                        "label_id": 13,
                        "label_type": "CurbRamp",
                        "severity": 4,
                        "correct": True,
                        "time_created": "2024-05-04T12:00:00Z",
                    },
                },
                {
                    # Validator-rejected label should be dropped
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-87.672, 41.872]},
                    "properties": {
                        "label_id": 14,
                        "label_type": "Obstacle",
                        "severity": 5,
                        "correct": False,
                        "time_created": "2024-05-05T12:00:00Z",
                    },
                },
            ],
        }
        result = normalize_city_barriers(
            sample,
            city,
            retrieved_at=datetime(2026, 12, 22, 10, 0, tzinfo=timezone.utc),
        )
        self.assertEqual([f["properties"]["label_id"] for f in result["features"]], [10, 13])
        first = result["features"][0]
        self.assertEqual(first["geometry"]["coordinates"], [-87.674123, 41.869123])
        self.assertEqual(first["properties"]["source"], SOURCE_KEY)
        self.assertEqual(first["properties"]["license"], LICENSE_SPDX)
        self.assertNotIn("user_id", first["properties"])
        self.assertNotIn("pano_id", first["properties"])

    def test_saved_barrier_files_meet_500_threshold_and_invariants(self) -> None:
        for city in load_focus_areas(DEFAULT_FOCUS_AREAS_PATH):
            path = DEFAULT_BARRIERS_DIR / f"{city.slug}.json"
            self.assertTrue(path.exists(), f"Missing barrier file for {city.slug}: {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(data["type"], "FeatureCollection")
            self.assertEqual(data["city"], city.slug)
            self.assertEqual(data["source"], SOURCE_KEY)
            self.assertEqual(data["license"], LICENSE_SPDX)
            features = data["features"]
            self.assertGreaterEqual(
                len(features),
                MIN_BARRIERS_PER_CITY,
                f"{city.slug} has only {len(features)} barriers (< {MIN_BARRIERS_PER_CITY})",
            )

            grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
            for feat in features:
                lng, lat = feat["geometry"]["coordinates"]
                self.assertTrue(city.contains(lng, lat))
                props = feat["properties"]
                self.assertEqual(props["source"], SOURCE_KEY)
                self.assertEqual(props["license"], LICENSE_SPDX)
                self.assertIn(props["barrier_type"], KNOWN_BARRIER_TYPES)
                self.assertIsInstance(props["label_id"], int)
                self.assertTrue(props["date"])
                self.assertIsNot(props.get("correct"), False)
                self.assertNotIn("user_id", props)
                sev = props["severity"]
                if sev is not None:
                    self.assertIn(sev, (1, 2, 3, 4, 5))
                cx = int(math.floor(lat / GRID_CELL_DEGREES))
                cy = int(math.floor(lng / GRID_CELL_DEGREES))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for prev_lat, prev_lng in grid.get((cx + dx, cy + dy), ()):
                            self.assertGreaterEqual(
                                haversine_meters(lat, lng, prev_lat, prev_lng),
                                DEDUP_RADIUS_METERS,
                            )
                grid.setdefault((cx, cy), []).append((lat, lng))

    def test_citywide_stats_contains_all_six_new_cities_with_provenance(self) -> None:
        self.assertTrue(DEFAULT_STATS_PATH.exists())
        data = json.loads(DEFAULT_STATS_PATH.read_text(encoding="utf-8"))
        self.assertEqual(data["source"], SOURCE_KEY)
        self.assertEqual(data["license"], LICENSE_SPDX)
        cities = data["cities"]
        for slug in (*EXPECTED_NEW_CITIES, "dc", "seattle"):
            self.assertIn(slug, cities)
            entry = cities[slug]
            self.assertEqual(entry["source"], SOURCE_KEY)
            self.assertEqual(entry["license"], LICENSE_SPDX)
            self.assertTrue(entry["source_url"].startswith("https://"))
            self.assertTrue(entry["launch_date"])
            self.assertGreater(entry["km_explored_no_overlap"], 0)


if __name__ == "__main__":
    unittest.main()
