"""Unit tests for one-page printable HTML and PDF city repair reports."""

from __future__ import annotations

import unittest
from pathlib import Path

from pipelines.reports.render_html import compute_scale_bar, format_usd, render_html_report
from pipelines.reports.render_pdf import render_pdf_report
from pipelines.reports.report_data import (
    CITY_NAMES,
    MODELED_DISCLAIMER,
    CityReport,
    CostSource,
    MapSnapshotData,
    TopRepair,
    build_city_report,
    deduplicate_sources,
    infer_repair_kind,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
REPORTS_DIR = REPO_ROOT / "data" / "reports"


def _sample_report() -> CityReport:
    src_typ = CostSource(
        tier="typical",
        name="City of San Diego Curb Ramp Group 1701 ($4,435.84/ramp)",
        url="https://www.sandiego.gov/example.pdf",
    )
    src_low = CostSource(
        tier="low",
        name="Louisiana DOTD 2023 Unit Prices ($2,200/each)",
        url="https://dotd.la.gov/example.pdf",
    )
    repairs = (
        TopRepair(
            rank=1,
            repair_id="repair:map:ps-test-1",
            barrier_type="missing_curb_ramp",
            repair_kind="curb_ramp",
            repair_label="ADA Curb Ramp",
            severity=5,
            lon=-122.3321,
            lat=47.6132,
            typical_cost_usd=4436.0,
            low_cost_usd=2200.0,
            high_cost_usd=25000.0,
            tags=(),
            cost_sources=(src_typ, src_low),
        ),
        TopRepair(
            rank=2,
            repair_id="repair:map:ps-test-2",
            barrier_type="obstruction",
            repair_kind="sign_relocation",
            repair_label="Sign or Small Object Relocation",
            severity=3,
            lon=-122.3305,
            lat=47.6145,
            typical_cost_usd=170.0,
            low_cost_usd=100.0,
            high_cost_usd=170.0,
            tags=("sign",),
            cost_sources=(src_typ,),
        ),
    )
    snapshot = MapSnapshotData(
        bbox=(-122.335, 47.611, -122.328, 47.616),
        streets=(((-122.334, 47.612), (-122.329, 47.615)),),
        barriers=((-122.333, 47.613),),
        destinations=((-122.331, 47.614, "healthcare"), (-122.330, 47.613, "transit")),
        repairs=repairs,
    )
    return CityReport(
        slug="seattle",
        city_name="Seattle, WA",
        generated_date="2026-12-22",
        modeled=True,
        disclaimer=MODELED_DISCLAIMER,
        budget_usd=5000.0,
        total_typical_usd=4606.0,
        total_low_usd=2300.0,
        total_high_usd=25170.0,
        total_mapped_barriers=104,
        top_repairs=repairs,
        cost_sources=deduplicate_sources(repairs),
        map_snapshot=snapshot,
    )


class TestCityReports(unittest.TestCase):
    def test_infer_repair_kind_maps_barrier_types_and_tags(self) -> None:
        self.assertEqual(infer_repair_kind("missing_curb_ramp", 4), "curb_ramp")
        self.assertEqual(infer_repair_kind("obstruction", 4, ("pole",)), "pole_relocation")
        self.assertEqual(infer_repair_kind("obstruction", 3, ("sign",)), "sign_relocation")
        self.assertEqual(infer_repair_kind("obstruction", 3, ("vegetation",)), "vegetation_trim")
        self.assertEqual(infer_repair_kind("obstruction", 4, ()), "object_bypass")
        self.assertEqual(
            infer_repair_kind("surface_problem", 3, ("height difference",)),
            "trip_hazard_fix",
        )
        self.assertEqual(
            infer_repair_kind("surface_problem", 4, ("height difference",)),
            "sidewalk_panel",
        )
        self.assertEqual(infer_repair_kind("no_sidewalk", 3, ("height difference",)), "sidewalk_panel")

    def test_deduplicate_sources_and_format_helpers(self) -> None:
        report = _sample_report()
        self.assertEqual(len(report.cost_sources), 2)
        self.assertEqual(format_usd(4606.0), "$4,606")
        self.assertEqual(format_usd(4606.5), "$4,606.50")
        bar_px, label = compute_scale_bar((-122.335, 47.611, -122.328, 47.616), 600.0)
        self.assertGreater(bar_px, 20.0)
        self.assertTrue(label.endswith("m") or label.endswith("km"))

    def test_render_html_report_has_print_css_map_table_and_sources(self) -> None:
        report = _sample_report()
        doc = render_html_report(report)
        self.assertIn("@page", doc)
        self.assertIn("@media print", doc)
        self.assertIn("window.print()", doc)
        self.assertIn("<svg", doc)
        self.assertIn("Seattle, WA", doc)
        self.assertIn("$4,606", doc)
        self.assertIn("ADA Curb Ramp", doc)
        self.assertIn("https://www.sandiego.gov/example.pdf", doc)
        self.assertIn("Modeled planning estimate only", doc)

    def test_render_pdf_report_produces_valid_single_page_pdf(self) -> None:
        report = _sample_report()
        pdf_bytes = render_pdf_report(report)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-1.4\n"))
        self.assertTrue(pdf_bytes.endswith(b"%%EOF\n"))
        self.assertIn(b"/Count 1", pdf_bytes)
        self.assertIn(b"xref\n", pdf_bytes)
        self.assertIn(b"startxref\n", pdf_bytes)
        self.assertIn(b"Seattle, WA - Accessibility Repair Report", pdf_bytes)
        self.assertIn(b"$4,606", pdf_bytes)
        self.assertIn(b"ADA Curb Ramp", pdf_bytes)
        self.assertIn(b"https://www.sandiego.gov/example.pdf", pdf_bytes)
        self.assertIn(b"Modeled planning estimate only", pdf_bytes)

    def test_all_nine_generated_city_reports_exist_and_are_valid(self) -> None:
        for slug in sorted(CITY_NAMES):
            html_path = REPORTS_DIR / f"{slug}.html"
            pdf_path = REPORTS_DIR / f"{slug}.pdf"
            self.assertTrue(html_path.is_file(), f"Missing {html_path}")
            self.assertTrue(pdf_path.is_file(), f"Missing {pdf_path}")

            html_text = html_path.read_text(encoding="utf-8")
            self.assertIn(CITY_NAMES[slug], html_text)
            self.assertIn("<svg", html_text)
            self.assertIn("Verified Public Cost Sources", html_text)
            self.assertIn("Modeled planning estimate only", html_text)

            pdf_bytes = pdf_path.read_bytes()
            self.assertTrue(pdf_bytes.startswith(b"%PDF-1.4\n"), f"Invalid PDF header: {slug}")
            self.assertTrue(pdf_bytes.endswith(b"%%EOF\n"), f"Invalid PDF EOF: {slug}")
            self.assertIn(b"/Count 1", pdf_bytes, f"Not single-page PDF: {slug}")
            self.assertIn(b"Total Modeled Cost", pdf_bytes, f"Missing total cost in PDF: {slug}")
            self.assertIn(b"Verified Public Cost Sources", pdf_bytes, f"Missing sources in PDF: {slug}")


if __name__ == "__main__":
    unittest.main()


def test_every_cost_source_fits_on_the_page() -> None:
    root = Path(__file__).resolve().parents[3]
    for slug in CITY_NAMES:
        report = build_city_report(slug, repo_root=root, generated_date="2026-12-22")
        pdf = render_pdf_report(report).decode("latin-1")
        printed = sum(pdf.count(f"([{tier}]") for tier in ("TYPICAL", "LOW", "HIGH"))
        assert printed == len(report.cost_sources), slug


def test_the_whole_disclaimer_is_printed() -> None:
    root = Path(__file__).resolve().parents[3]
    report = build_city_report("chicago", repo_root=root, generated_date="2026-12-22")
    pdf = render_pdf_report(report).decode("latin-1")
    assert "guarantees." in pdf
