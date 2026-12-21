"""Unit and data-integrity tests for Project Sidewalk barrier imports."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from pipelines.barriers.import_barriers import (
    CITY_AREAS,
    DEFAULT_OUTPUT_DIR,
    LICENSE_SPDX,
    LICENSE_URL,
    normalize_feature_collection,
    run,
)

SAMPLE_RAW_GEOJSON = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [-77.042, 38.908]},
            "properties": {
                "label_id": 101,
                "user_id": "private-user-uuid",
                "label_type": "Obstacle",
                "severity": 3,
            },
        }
    ],
}


class TestImportBarriers(unittest.TestCase):
    def test_normalize_attaches_source_and_cc0_license_and_strips_user_id(self) -> None:
        config = CITY_AREAS[0]
        normalized = normalize_feature_collection(SAMPLE_RAW_GEOJSON, config)

        self.assertEqual(normalized["type"], "FeatureCollection")
        self.assertEqual(normalized["license"], LICENSE_SPDX)
        self.assertEqual(normalized["license_url"], LICENSE_URL)
        self.assertEqual(len(normalized["features"]), 1)

        props = normalized["features"][0]["properties"]
        self.assertEqual(props["source"], f"Project Sidewalk ({config.name})")
        self.assertEqual(props["license"], LICENSE_SPDX)
        self.assertEqual(props["license_url"], LICENSE_URL)
        self.assertNotIn("user_id", props)

    def test_normalize_drops_out_of_bbox_and_rejected_features(self) -> None:
        config = CITY_AREAS[0]
        payload = {
            "type": "FeatureCollection",
            "features": [
                SAMPLE_RAW_GEOJSON["features"][0],
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-77.09, 38.95]},
                    "properties": {"label_id": 102, "label_type": "Obstacle", "correct": True},
                },
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-77.042, 38.908]},
                    "properties": {"label_id": 103, "label_type": "NoCurbRamp", "correct": False},
                },
            ],
        }
        normalized = normalize_feature_collection(payload, config)
        self.assertEqual(len(normalized["features"]), 1)
        self.assertEqual(normalized["features"][0]["properties"]["label_id"], 101)

    def test_normalize_rejects_non_feature_collection(self) -> None:
        with self.assertRaises(ValueError):
            normalize_feature_collection({"type": "Point"}, CITY_AREAS[0])

    def test_run_saves_dc_and_seattle_barriers(self) -> None:
        seattle_geojson = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [-122.331, 47.613]},
                    "properties": {
                        "label_id": 202,
                        "user_id": "private-user-uuid",
                        "label_type": "Obstacle",
                        "severity": 3,
                    },
                }
            ],
        }
        responses = []
        for payload in (SAMPLE_RAW_GEOJSON, seattle_geojson):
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
                self.assertEqual(data["features"][0]["properties"]["license"], LICENSE_SPDX)

    def test_saved_data_files_have_source_and_cc0_license_on_every_feature(self) -> None:
        for city in CITY_AREAS:
            path = DEFAULT_OUTPUT_DIR / f"{city.slug}_barriers.geojson"
            self.assertTrue(path.exists(), f"Missing imported barrier file: {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(data["type"], "FeatureCollection")
            self.assertEqual(data["license"], LICENSE_SPDX)
            self.assertGreater(len(data["features"]), 0)
            for feature in data["features"]:
                lng, lat = feature["geometry"]["coordinates"]
                self.assertTrue(city.bbox.contains(lng, lat), f"Point outside bbox in {city.slug}")
                props = feature["properties"]
                self.assertTrue(props.get("source"), "Feature missing source")
                self.assertEqual(props.get("license"), LICENSE_SPDX)
                self.assertIsNot(props.get("correct"), False)
                self.assertNotIn("user_id", props)


if __name__ == "__main__":
    unittest.main()
