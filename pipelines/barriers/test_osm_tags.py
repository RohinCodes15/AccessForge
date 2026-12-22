"""Tests for the OSM tag-based barrier fallback pipeline."""

from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from pipelines.barriers import osm_tags
from pipelines.barriers.osm_tags import (
    LICENSE_SPDX,
    SOURCE_NAME,
    BBox,
    build_overpass_query,
    build_payload,
    classify_tags,
    extract_barriers,
    run_for_city,
)

TEST_BBOX = BBox(south=37.50, west=-122.02, north=37.58, east=-121.92)
FREMONT_PATH = Path(__file__).resolve().parents[2] / "data" / "barriers" / "fremont.json"


class TestOsmBarrierFallback(unittest.TestCase):
    def test_flags_all_required_barrier_tag_types(self) -> None:
        cases = [
            ({"kerb": "raised"}, "missing_curb_ramp", ("kerb=raised",)),
            ({"highway": "steps"}, "steep_slope", ("highway=steps",)),
            (
                {"highway": "residential", "sidewalk": "no"},
                "no_sidewalk",
                ("sidewalk=no",),
            ),
            (
                {"highway": "secondary", "sidewalk:both": "no"},
                "no_sidewalk",
                ("sidewalk:both=no",),
            ),
            ({"wheelchair": "no"}, "obstruction", ("wheelchair=no",)),
            (
                {"highway": "footway", "surface": "cobblestone"},
                "surface_problem",
                ("surface=cobblestone",),
            ),
            (
                {"highway": "path", "surface": "gravel"},
                "surface_problem",
                ("surface=gravel",),
            ),
            (
                {"highway": "footway", "smoothness": "very_bad"},
                "surface_problem",
                ("smoothness=very_bad",),
            ),
        ]
        for tags, expected_type, expected_reasons in cases:
            with self.subTest(tags=tags):
                result = classify_tags(tags)
                self.assertEqual(result, (expected_type, expected_reasons))

    def test_ignores_accessible_and_non_pedestrian_elements(self) -> None:
        non_barriers = [
            {"kerb": "flush"},
            {"kerb": "lowered"},
            {"highway": "footway", "surface": "asphalt"},
            {"highway": "residential", "sidewalk": "both"},
            {"highway": "motorway", "sidewalk": "no"},
            {"leisure": "park", "surface": "grass"},
            {"wheelchair": "yes"},
            {},
        ]
        for tags in non_barriers:
            with self.subTest(tags=tags):
                self.assertIsNone(classify_tags(tags))

    def test_extract_barriers_sets_source_deduplicates_and_preserves_osm_id(self) -> None:
        elements = [
            {
                "type": "node",
                "id": 101,
                "lat": 37.55,
                "lon": -121.97,
                "tags": {"kerb": "raised"},
            },
            {
                # Duplicate within 5m of node/101; dropped by deduplication.
                "type": "node",
                "id": 102,
                "lat": 37.55001,
                "lon": -121.97001,
                "tags": {"kerb": "raised"},
            },
            {
                "type": "way",
                "id": 202,
                "center": {"lat": 37.551, "lon": -121.971},
                "tags": {"highway": "steps", "wheelchair": "no"},
            },
            {
                "type": "way",
                "id": 303,
                "center": {"lat": 37.552, "lon": -121.972},
                "tags": {"highway": "residential", "sidewalk": "no", "surface": "gravel"},
            },
            {
                "type": "node",
                "id": 404,
                "lat": 37.553,
                "lon": -121.973,
                "tags": {"kerb": "lowered"},
            },
            {
                "type": "node",
                "id": 505,
                "lat": 38.0,
                "lon": -122.5,
                "tags": {"kerb": "raised"},
            },
        ]

        barriers = extract_barriers(elements, bbox=TEST_BBOX)

        self.assertEqual([b.osm_id for b in barriers], [101, 202, 303])
        self.assertEqual([b.osm_ref for b in barriers], ["node/101", "way/202", "way/303"])
        self.assertTrue(all(b.source == SOURCE_NAME for b in barriers))
        self.assertEqual(barriers[0].barrier_type, "missing_curb_ramp")
        self.assertEqual(barriers[1].reasons, ("highway=steps", "wheelchair=no"))
        self.assertEqual(barriers[2].reasons, ("sidewalk=no", "surface=gravel"))

    def test_extract_barriers_computes_way_center_from_nodes_when_needed(self) -> None:
        elements = [
            {"type": "node", "id": 1, "lat": 37.54, "lon": -121.96},
            {"type": "node", "id": 2, "lat": 37.56, "lon": -121.98},
            {
                "type": "way",
                "id": 999,
                "nodes": [1, 2],
                "tags": {"highway": "footway", "surface": "dirt"},
            },
        ]
        barriers = extract_barriers(elements, bbox=TEST_BBOX)
        self.assertEqual(len(barriers), 1)
        self.assertAlmostEqual(barriers[0].lat, 37.55)
        self.assertAlmostEqual(barriers[0].lon, -121.97)
        self.assertEqual(barriers[0].osm_id, 999)
        self.assertEqual(barriers[0].source, "osm_inferred")

    def test_build_overpass_query_contains_all_barrier_filters(self) -> None:
        query = build_overpass_query(TEST_BBOX)
        for token in (
            '"kerb"="raised"',
            '"highway"="steps"',
            '"sidewalk"="no"',
            '"wheelchair"="no"',
            '"surface"~',
            "out center tags;",
        ):
            self.assertIn(token, query)

    def test_run_for_city_writes_unified_geojson_schema(self) -> None:
        sample_elements = [
            {
                "type": "node",
                "id": 777,
                "lat": 37.557123456,
                "lon": -121.976123456,
                "tags": {"kerb": "raised", "check_date": "2024-03-01"},
            }
        ]
        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir) / "fremont.json"
            with patch.object(osm_tags, "fetch_osm_elements", return_value=sample_elements):
                payload = run_for_city("fremont", out)
            written = json.loads(out.read_text(encoding="utf-8"))

        self.assertEqual(payload["count"], 1)
        self.assertEqual(written["type"], "FeatureCollection")
        self.assertEqual(written["city"], "fremont")
        self.assertEqual(written["source"], "osm_inferred")
        self.assertEqual(written["license"], LICENSE_SPDX)
        self.assertTrue(written["modeled"])
        feature = written["features"][0]
        self.assertEqual(feature["geometry"]["coordinates"], [-121.976123, 37.557123])
        props = feature["properties"]
        self.assertEqual(props["id"], "node/777")
        self.assertEqual(props["label_id"], "node/777")
        self.assertEqual(props["barrier_type"], "missing_curb_ramp")
        self.assertEqual(props["source"], "osm_inferred")
        self.assertEqual(props["license"], LICENSE_SPDX)
        self.assertEqual(props["date"], "2024-03-01")
        self.assertTrue(props["modeled"])

    def test_build_payload_counts_summary(self) -> None:
        barriers = extract_barriers(
            [
                {
                    "type": "node",
                    "id": 10,
                    "lat": 37.55,
                    "lon": -121.97,
                    "tags": {"kerb": "raised"},
                }
            ],
            bbox=TEST_BBOX,
        )
        payload = build_payload(
            city="fremont",
            bbox=TEST_BBOX,
            barriers=barriers,
            retrieved_at=datetime(2026, 12, 21, 22, 0, tzinfo=timezone.utc),
        )
        self.assertEqual(payload["retrieved_at"], "2026-12-21T22:00:00Z")
        self.assertEqual(payload["counts"]["by_barrier_type"], {"missing_curb_ramp": 1})
        self.assertEqual(payload["counts"]["by_reason"], {"kerb=raised": 1})

    def test_fremont_data_file_matches_unified_schema_with_modeled_flag(self) -> None:
        data = json.loads(FREMONT_PATH.read_text(encoding="utf-8"))
        self.assertEqual(data["type"], "FeatureCollection")
        self.assertEqual(data["city"], "fremont")
        self.assertEqual(data["source"], SOURCE_NAME)
        self.assertEqual(data["license"], LICENSE_SPDX)
        self.assertTrue(data["modeled"])
        self.assertGreater(len(data["features"]), 0)
        self.assertEqual(data["count"], len(data["features"]))
        for feature in data["features"]:
            props = feature["properties"]
            self.assertEqual(props["source"], SOURCE_NAME)
            self.assertEqual(props["license"], LICENSE_SPDX)
            self.assertTrue(props["modeled"])
            self.assertIn("barrier_type", props)
            self.assertIn("severity", props)
            self.assertTrue(props["date"])


if __name__ == "__main__":
    unittest.main()
