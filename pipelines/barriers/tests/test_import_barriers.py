"""Unit and data-integrity tests for Project Sidewalk barrier imports."""

from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

from pipelines.barriers.import_barriers import (
    CITY_AREAS,
    DEFAULT_OUTPUT_DIR,
    LICENSE_SPDX,
    LICENSE_URL,
    SOURCE_KEY,
    normalize_feature_collection,
    run,
    should_include_label,
)

FIXTURE_PATH = Path(__file__).resolve().parent / "fixtures" / "raw_labels_sample.geojson"
DEMO_PLACES_PATH = (
    Path(__file__).resolve().parents[3] / "apps" / "web" / "src" / "lib" / "demo-places.json"
)


class TestImportBarriers(unittest.TestCase):
    def test_should_include_label_filters_barrier_types_and_severe_curb_ramps(self) -> None:
        self.assertTrue(should_include_label("NoCurbRamp", None, None))
        self.assertTrue(should_include_label("Obstacle", 1, True))
        self.assertTrue(should_include_label("SurfaceProblem", 4, None))
        self.assertTrue(should_include_label("NoSidewalk", None, None))
        self.assertTrue(should_include_label("CurbRamp", 3, True))
        self.assertTrue(should_include_label("CurbRamp", 5, None))
        self.assertFalse(should_include_label("CurbRamp", 2, True))
        self.assertFalse(should_include_label("CurbRamp", 1, True))
        self.assertFalse(should_include_label("CurbRamp", None, True))
        self.assertFalse(should_include_label("Other", 5, True))
        self.assertFalse(should_include_label("NoCurbRamp", 5, False))

    def test_normalize_from_saved_sample_response(self) -> None:
        raw_payload = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
        dc_config = CITY_AREAS[0]
        fixed_time = datetime(2026, 12, 21, 18, 0, tzinfo=timezone.utc)

        normalized = normalize_feature_collection(
            raw_payload, dc_config, retrieved_at=fixed_time
        )

        self.assertEqual(normalized["type"], "FeatureCollection")
        self.assertEqual(normalized["city"], "dc")
        self.assertEqual(normalized["source"], SOURCE_KEY)
        self.assertEqual(normalized["license"], LICENSE_SPDX)
        self.assertEqual(normalized["license_url"], LICENSE_URL)
        self.assertFalse(normalized["modeled"])
        self.assertEqual(normalized["retrieved_at"], "2026-12-21T18:00:00Z")

        # Kept: 1001 (NoCurbRamp, beats 1002 within 5m), 1003 (CurbRamp sev 3),
        # 1006 (Obstacle), 1007 (SurfaceProblem), 1008 (NoSidewalk).
        # Dropped: 1002 (5m dup), 1004 (CurbRamp sev 2), 1005 (CurbRamp sev null),
        # 1009 (correct=false), 1010 (Other), 1011 (outside bbox).
        kept_ids = [f["properties"]["label_id"] for f in normalized["features"]]
        self.assertEqual(kept_ids, [1001, 1003, 1006, 1007, 1008])
        self.assertEqual(normalized["count"], 5)

        first = normalized["features"][0]
        self.assertEqual(first["geometry"]["coordinates"], [-77.024712, 38.898612])
        props = first["properties"]
        self.assertEqual(props["source"], SOURCE_KEY)
        self.assertEqual(props["license"], LICENSE_SPDX)
        self.assertEqual(props["label_id"], 1001)
        self.assertEqual(props["barrier_type"], "missing_curb_ramp")
        self.assertEqual(props["severity"], 4)
        self.assertEqual(props["date"], "2019-06-14T18:22:10.123Z")
        self.assertFalse(props["modeled"])
        # Unused raw fields and user_id are dropped.
        for dropped in ("user_id", "pano_id", "camera_heading", "canvas_x", "validations"):
            self.assertNotIn(dropped, props)

        curb_ramp_sev3 = normalized["features"][1]["properties"]
        self.assertEqual(curb_ramp_sev3["label_type"], "CurbRamp")
        self.assertEqual(curb_ramp_sev3["barrier_type"], "missing_curb_ramp")
        self.assertEqual(curb_ramp_sev3["severity"], 3)

    def test_normalize_rejects_non_feature_collection(self) -> None:
        with self.assertRaises(ValueError):
            normalize_feature_collection({"type": "Point"}, CITY_AREAS[0])

    def test_run_saves_dc_and_seattle_barriers_from_sample_responses(self) -> None:
        dc_sample = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
        seattle_sample = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-122.32984812, 47.59831745]},
                    "properties": {
                        "label_id": 2001,
                        "user_id": "private-user-uuid",
                        "label_type": "Obstacle",
                        "severity": 3,
                        "time_created": "2020-05-01T08:00:00Z",
                    },
                }
            ],
        }
        responses = []
        for payload in (dc_sample, seattle_sample):
            mock_response = MagicMock()
            mock_response.read.return_value = json.dumps(payload).encode("utf-8")
            mock_response.__enter__.return_value = mock_response
            mock_response.__exit__.return_value = None
            responses.append(mock_response)

        with tempfile.TemporaryDirectory() as tmp:
            with patch("pipelines.barriers.import_barriers.urlopen", side_effect=responses):
                saved = run(output_dir=Path(tmp))

            self.assertEqual(set(saved.keys()), {"dc", "seattle"})
            for path in saved.values():
                self.assertTrue(path.exists())
                data = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(data["license"], LICENSE_SPDX)
                self.assertEqual(data["source"], SOURCE_KEY)
                self.assertGreater(len(data["features"]), 0)

    def test_city_bboxes_cover_featured_demo_places(self) -> None:
        demo_places = json.loads(DEMO_PLACES_PATH.read_text(encoding="utf-8"))["cities"]
        mapping = {"dc": "washington_dc", "seattle": "seattle"}
        for city in CITY_AREAS:
            places = demo_places[mapping[city.slug]]["places"]
            for place in places:
                self.assertTrue(
                    city.bbox.contains(place["longitude"], place["latitude"]),
                    f"{city.slug} bbox misses featured place {place['name']}",
                )

    def test_saved_data_files_have_thousands_of_clean_records(self) -> None:
        for city in CITY_AREAS:
            path = DEFAULT_OUTPUT_DIR / f"{city.slug}_barriers.geojson"
            self.assertTrue(path.exists(), f"Missing imported barrier file: {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(data["type"], "FeatureCollection")
            self.assertEqual(data["license"], LICENSE_SPDX)
            self.assertEqual(data["source"], SOURCE_KEY)
            self.assertGreaterEqual(len(data["features"]), 1000)
            for feature in data["features"]:
                lng, lat = feature["geometry"]["coordinates"]
                self.assertTrue(city.bbox.contains(lng, lat), f"Point outside bbox in {city.slug}")
                props = feature["properties"]
                self.assertEqual(props.get("source"), SOURCE_KEY)
                self.assertEqual(props.get("license"), LICENSE_SPDX)
                self.assertIsInstance(props.get("label_id"), int)
                self.assertTrue(props.get("date"))
                self.assertIsNot(props.get("correct"), False)
                self.assertNotIn("user_id", props)


if __name__ == "__main__":
    unittest.main()
