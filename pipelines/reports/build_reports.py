"""CLI to generate one-page printable HTML and PDF reports for all nine cities."""

from __future__ import annotations

import argparse
from pathlib import Path

from .render_html import format_usd, render_html_report
from .render_pdf import render_pdf_report
from .report_data import CITY_NAMES, build_city_report

DEFAULT_OUTPUT_DIR = Path("data/reports")


def generate_reports(
    repo_root: Path,
    output_dir: Path,
    cities: list[str] | None = None,
    generated_date: str | None = None,
) -> list[tuple[str, int, float, int, Path, Path]]:
    """Build and write HTML + PDF one-page reports for the requested city slugs."""
    slugs = cities or sorted(CITY_NAMES)
    output_dir.mkdir(parents=True, exist_ok=True)
    summary: list[tuple[str, int, float, int, Path, Path]] = []
    for slug in slugs:
        report = build_city_report(slug, repo_root=repo_root, generated_date=generated_date)
        html_path = output_dir / f"{slug}.html"
        pdf_path = output_dir / f"{slug}.pdf"
        html_path.write_text(render_html_report(report), encoding="utf-8")
        pdf_path.write_bytes(render_pdf_report(report))
        summary.append(
            (
                slug,
                len(report.top_repairs),
                report.total_typical_usd,
                len(report.cost_sources),
                html_path,
                pdf_path,
            )
        )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate one-page printable HTML and PDF repair reports per city."
    )
    parser.add_argument(
        "--cities",
        nargs="*",
        default=None,
        help="Optional subset of city slugs (default: all nine cities).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory to write <slug>.html and <slug>.pdf files.",
    )
    parser.add_argument(
        "--date",
        default=None,
        help="Optional ISO date string to stamp on reports (default: today).",
    )
    args = parser.parse_args()
    repo_root = Path.cwd()
    rows = generate_reports(
        repo_root=repo_root,
        output_dir=args.output_dir,
        cities=args.cities,
        generated_date=args.date,
    )
    for slug, count, total, n_sources, html_path, pdf_path in rows:
        print(
            f"{slug:10s}: {count:2d} repairs, {format_usd(total):>8s}, "
            f"{n_sources:2d} sources -> {html_path.name}, {pdf_path.name}"
        )


if __name__ == "__main__":
    main()
