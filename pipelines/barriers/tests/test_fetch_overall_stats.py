"""Unit tests for Project Sidewalk overallStats fetcher."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from pipelines.barriers.fetch_overall_stats import (
    CITIES,
    CityConfig,
    fetch_city_stats,
    run,
    save_city_stats,
    validate_stats_payload,
)

SAMPLE_STATS = {
    "launch_date": "2015-10-17",
    "km_explored": 5610.35,
    "labels": {"label_count": 300000},
}


class TestFetchOverallStats(unittest.TestCase):
    def test_validate_stats_payload_accepts_valid_dict(self) -> None:
        validated = validate_stats_payload(SAMPLE_STATS, "Washington, DC")
        self.assertEqual(validated["launch_date"], "2015-10-17")
        self.assertEqual(validated["km_explored"], 5610.35)

    def test_validate_stats_payload_rejects_non_dict(self) -> None:
        with self.assertRaises(ValueError):
            validate_stats_payload(["not", "a", "dict"], "Seattle")

    def test_validate_stats_payload_rejects_missing_required_keys(self) -> None:
        with self.assertRaises(ValueError):
            validate_stats_payload({"launch_date": "2019-01-01"}, "Seattle")

    def test_fetch_city_stats_parses_http_json(self) -> None:
        mock_response = MagicMock()
        mock_response.read.return_value = json.dumps(SAMPLE_STATS).encode("utf-8")
        mock_response.__enter__.return_value = mock_response
        mock_response.__exit__.return_value = None

        city = CityConfig(slug="dc", name="Washington, DC", url="https://example.test/stats")
        with patch("pipelines.barriers.fetch_overall_stats.urlopen", return_value=mock_response):
            result = fetch_city_stats(city, timeout_seconds=5.0)

        self.assertEqual(result, SAMPLE_STATS)

    def test_save_city_stats_writes_formatted_json(self) -> None:
        city = CITIES[0]
        with tempfile.TemporaryDirectory() as tmp:
            output_path = save_city_stats(city, SAMPLE_STATS, Path(tmp))
            self.assertEqual(output_path.name, "dc_overall_stats.json")
            loaded = json.loads(output_path.read_text(encoding="utf-8"))
            self.assertEqual(loaded["launch_date"], SAMPLE_STATS["launch_date"])
            self.assertEqual(loaded["km_explored"], SAMPLE_STATS["km_explored"])
            self.assertEqual(loaded["source"], f"Project Sidewalk ({city.name})")
            self.assertEqual(loaded["source_url"], city.url)
            self.assertEqual(loaded["license"], "CC0-1.0")

    def test_run_saves_all_configured_cities(self) -> None:
        mock_response = MagicMock()
        mock_response.read.return_value = json.dumps(SAMPLE_STATS).encode("utf-8")
        mock_response.__enter__.return_value = mock_response
        mock_response.__exit__.return_value = None

        with tempfile.TemporaryDirectory() as tmp:
            with patch("pipelines.barriers.fetch_overall_stats.urlopen", return_value=mock_response):
                saved = run(output_dir=Path(tmp))

            self.assertEqual(set(saved.keys()), {"dc", "seattle"})
            for path in saved.values():
                self.assertTrue(path.exists())


if __name__ == "__main__":
    unittest.main()
