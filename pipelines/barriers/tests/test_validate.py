"""Unit and repository-wide tests for pipelines/barriers/validate.py."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from typing import Any

from pipelines.barriers.validate import (
    DEFAULT_BARRIERS_DIR,
    format_summary,
    main,
    validate_barrier_file,
    validate_directory,
)


def _make_collection(
    features: list[dict[str, Any]],
    *,
    city: str = "dc",
    source: str | None = "project_sidewalk",
    license_val: str | None = "CC0-1.0",
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "type": "FeatureCollection",
        "city": city,
        "features": features,
    }
    if source is not None:
        payload["source"] = source
    if license_val is not None:
        payload["license"] = license_val
    return payload


def _make_feature(
    feat_id: str = "ps-dc-1",
    lng: float = -77.0247,
    lat: float = 38.8986,
    barrier_type: str = "missing_curb_ramp",
    severity: Any = 4,
    source: Any = "project_sidewalk",
    license_val: Any = "CC0-1.0",
) -> dict[str, Any]:
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [lng, lat]},
        "properties": {
            "id": feat_id,
            "barrier_type": barrier_type,
            "severity": severity,
            "source": source,
            "license": license_val,
        },
    }


class TestValidateBarriers(unittest.TestCase):
    def _write_and_validate(self, payload: dict[str, Any], name: str = "dc_barriers.geojson"):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / name
            path.write_text(json.dumps(payload), encoding="utf-8")
            return validate_barrier_file(path)

    def test_valid_collection_passes(self) -> None:
        payload = _make_collection(
            [
                _make_feature("ps-dc-1", -77.0247, 38.8986, "missing_curb_ramp", 4),
                _make_feature("ps-dc-2", -77.0250, 38.8990, "obstruction", None),
            ]
        )
        result = self._write_and_validate(payload)
        self.assertTrue(result.ok, result.errors)
        self.assertEqual(result.total, 2)
        self.assertEqual(result.by_type, {"missing_curb_ramp": 1, "obstruction": 1})
        self.assertIn("[OK] dc", format_summary([result]))

    def test_rejects_coordinates_outside_city_bbox(self) -> None:
        payload = _make_collection([_make_feature("ps-dc-oob", -122.33, 47.60)])
        result = self._write_and_validate(payload)
        self.assertFalse(result.ok)
        self.assertTrue(any("outside city bbox" in err for err in result.errors))

    def test_rejects_unknown_barrier_type(self) -> None:
        payload = _make_collection([_make_feature("ps-dc-badtype", barrier_type="pothole")])
        result = self._write_and_validate(payload)
        self.assertFalse(result.ok)
        self.assertTrue(any("unknown barrier_type" in err for err in result.errors))

    def test_rejects_invalid_severity_values(self) -> None:
        for bad_severity in (0, 6, True, "high", 2.5):
            with self.subTest(severity=bad_severity):
                payload = _make_collection([_make_feature("ps-dc-sev", severity=bad_severity)])
                result = self._write_and_validate(payload)
                self.assertFalse(result.ok)
                self.assertTrue(any("severity" in err for err in result.errors))

    def test_rejects_missing_source_or_license(self) -> None:
        payload = _make_collection(
            [_make_feature("ps-dc-nosrc", source="", license_val=None)],
            source="",
            license_val="",
        )
        result = self._write_and_validate(payload)
        self.assertFalse(result.ok)
        self.assertTrue(any("missing source" in err for err in result.errors))
        self.assertTrue(any("missing license" in err for err in result.errors))

    def test_rejects_duplicates_within_5_meters(self) -> None:
        # ~2.2 meters apart at 38.9 N.
        payload = _make_collection(
            [
                _make_feature("ps-dc-1", -77.024700, 38.898600),
                _make_feature("ps-dc-2", -77.024700, 38.898620),
            ]
        )
        result = self._write_and_validate(payload)
        self.assertFalse(result.ok)
        self.assertTrue(any("duplicate within 5m" in err for err in result.errors))

    def test_accepts_barriers_more_than_5_meters_apart(self) -> None:
        # ~11 meters apart.
        payload = _make_collection(
            [
                _make_feature("ps-dc-1", -77.024700, 38.898600),
                _make_feature("ps-dc-2", -77.024700, 38.898700),
            ]
        )
        result = self._write_and_validate(payload)
        self.assertTrue(result.ok, result.errors)

    def test_all_repository_barrier_files_pass_validation(self) -> None:
        results = validate_directory(DEFAULT_BARRIERS_DIR)
        cities = {r.city for r in results}
        self.assertEqual(cities, {"dc", "seattle", "fremont"})
        for result in results:
            self.assertTrue(result.ok, f"{result.city} failed: {result.errors[:5]}")
        self.assertEqual(main(["--barriers-dir", str(DEFAULT_BARRIERS_DIR)]), 0)


if __name__ == "__main__":
    unittest.main()
