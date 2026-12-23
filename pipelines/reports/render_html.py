"""Render a self-contained, one-page printable HTML report with an inline SVG map snapshot."""

from __future__ import annotations

import html
import math

from .report_data import BARRIER_LABELS, CityReport, MapSnapshotData

SVG_WIDTH = 680
SVG_HEIGHT = 215
SVG_PAD = 18
METERS_PER_DEG_LAT = 111_320.0


def format_usd(amount: float) -> str:
    """Format a USD dollar figure cleanly for tables and KPI cards."""
    if abs(amount - round(amount)) < 0.005:
        return f"${int(round(amount)):,}"
    return f"${amount:,.2f}"


def compute_scale_bar(
    bbox: tuple[float, float, float, float], width_px: float
) -> tuple[float, str]:
    """Return (bar_width_px, label) for a clean metric map scale bar."""
    min_lon, min_lat, max_lon, max_lat = bbox
    mid_lat = (min_lat + max_lat) / 2.0
    meters_total = max(
        1.0, (max_lon - min_lon) * METERS_PER_DEG_LAT * math.cos(math.radians(mid_lat))
    )
    target_m = meters_total * 0.22
    nice_steps = (50, 100, 200, 250, 500, 1000, 2000)
    chosen_m = min(nice_steps, key=lambda step: abs(step - target_m))
    bar_px = max(24.0, min(width_px * 0.35, (chosen_m / meters_total) * width_px))
    label = f"{chosen_m // 1000} km" if chosen_m >= 1000 else f"{chosen_m} m"
    return bar_px, label


def _make_projector(
    bbox: tuple[float, float, float, float], width: float, height: float, pad: float
):
    min_lon, min_lat, max_lon, max_lat = bbox
    mid_lat = (min_lat + max_lat) / 2.0
    cos_lat = max(0.1, math.cos(math.radians(mid_lat)))
    span_x = max(1e-6, (max_lon - min_lon) * cos_lat)
    span_y = max(1e-6, max_lat - min_lat)
    inner_w = width - 2 * pad
    inner_h = height - 2 * pad
    scale = min(inner_w / span_x, inner_h / span_y)
    drawn_w = span_x * scale
    drawn_h = span_y * scale
    off_x = pad + (inner_w - drawn_w) / 2.0
    off_y = pad + (inner_h - drawn_h) / 2.0

    def project(lon: float, lat: float) -> tuple[float, float]:
        x = off_x + (lon - min_lon) * cos_lat * scale
        y = off_y + (max_lat - lat) * scale
        return round(x, 1), round(y, 1)

    return project, drawn_w


def render_map_svg(snapshot: MapSnapshotData, city_name: str) -> str:
    """Render an accessible inline SVG map snapshot of streets, barriers, and top repairs."""
    project, drawn_w = _make_projector(snapshot.bbox, SVG_WIDTH, SVG_HEIGHT, SVG_PAD)
    parts: list[str] = [
        f'<svg class="map-svg" viewBox="0 0 {SVG_WIDTH} {SVG_HEIGHT}" '
        f'role="img" aria-label="Map snapshot of {html.escape(city_name)} showing '
        f'{len(snapshot.repairs)} top modeled repairs and surrounding street network">',
        f'<rect x="0" y="0" width="{SVG_WIDTH}" height="{SVG_HEIGHT}" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>',
    ]

    # Street network layer
    street_cmds: list[str] = []
    for line in snapshot.streets:
        if len(line) < 2:
            continue
        x0, y0 = project(line[0][0], line[0][1])
        segs = [f"M{x0} {y0}"]
        for pt in line[1:]:
            xi, yi = project(pt[0], pt[1])
            segs.append(f"L{xi} {yi}")
        street_cmds.append(" ".join(segs))
    if street_cmds:
        parts.append(
            f'<path d="{" ".join(street_cmds)}" fill="none" stroke="#cbd5e1" '
            'stroke-width="1.0" stroke-linecap="round"/>'
        )

    # Mapped background barriers
    if snapshot.barriers:
        dots = [
            f'<circle cx="{x}" cy="{y}" r="1.7" fill="#94a3b8" fill-opacity="0.55"/>'
            for lon, lat in snapshot.barriers
            for x, y in [project(lon, lat)]
        ]
        parts.append(f'<g aria-hidden="true">{"".join(dots)}</g>')

    # Destinations: squares for healthcare/clinics, diamonds for transit
    dest_elems: list[str] = []
    for lon, lat, category in snapshot.destinations:
        x, y = project(lon, lat)
        if category == "healthcare":
            dest_elems.append(
                f'<rect x="{x - 3.2:.1f}" y="{y - 3.2:.1f}" width="6.4" height="6.4" '
                'fill="#0f766e" stroke="#ffffff" stroke-width="0.9"/>'
            )
        elif category == "transit":
            dest_elems.append(
                f'<polygon points="{x:.1f},{y - 3.8:.1f} {x + 3.8:.1f},{y:.1f} '
                f'{x:.1f},{y + 3.8:.1f} {x - 3.8:.1f},{y:.1f}" '
                'fill="#1d4ed8" stroke="#ffffff" stroke-width="0.9"/>'
            )
    if dest_elems:
        parts.append(f'<g aria-hidden="true">{"".join(dest_elems)}</g>')

    # Top modeled repairs (numbered high-contrast circles)
    for repair in snapshot.repairs:
        x, y = project(repair.lon, repair.lat)
        parts.append(
            f'<g><circle cx="{x}" cy="{y}" r="8.5" fill="#b91c1c" stroke="#ffffff" stroke-width="1.5"/>'
            f'<text x="{x}" y="{y + 3.0:.1f}" text-anchor="middle" font-size="8.5" '
            f'font-weight="700" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif">'
            f'{repair.rank}</text></g>'
        )

    # Scale bar in bottom-left
    bar_px, bar_label = compute_scale_bar(snapshot.bbox, max(120.0, drawn_w))
    sx, sy = 14.0, SVG_HEIGHT - 14.0
    parts.append(
        f'<g><rect x="{sx - 4:.1f}" y="{sy - 14:.1f}" width="{bar_px + 44:.1f}" height="18" '
        'rx="3" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.7"/>'
        f'<line x1="{sx:.1f}" y1="{sy - 3:.1f}" x2="{sx + bar_px:.1f}" y2="{sy - 3:.1f}" '
        'stroke="#0f172a" stroke-width="2"/>'
        f'<text x="{sx + bar_px + 5:.1f}" y="{sy:.1f}" font-size="8.5" fill="#0f172a" '
        f'font-family="system-ui, -apple-system, sans-serif">{html.escape(bar_label)}</text></g>'
    )

    # Legend in bottom-right
    lx = SVG_WIDTH - 246
    ly = SVG_HEIGHT - 28
    parts.append(
        f'<g><rect x="{lx}" y="{ly}" width="236" height="20" rx="3" '
        'fill="#ffffff" fill-opacity="0.92" stroke="#cbd5e1" stroke-width="0.7"/>'
        f'<circle cx="{lx + 11}" cy="{ly + 10}" r="4.5" fill="#b91c1c"/>'
        f'<text x="{lx + 19}" y="{ly + 13}" font-size="8.5" fill="#0f172a">Top repair</text>'
        f'<rect x="{lx + 72}" y="{ly + 6.5}" width="7" height="7" fill="#0f766e"/>'
        f'<text x="{lx + 83}" y="{ly + 13}" font-size="8.5" fill="#0f172a">Clinic</text>'
        f'<polygon points="{lx + 119},{ly + 6} {lx + 123},{ly + 10} {lx + 119},{ly + 14} {lx + 115},{ly + 10}" fill="#1d4ed8"/>'
        f'<text x="{lx + 127}" y="{ly + 13}" font-size="8.5" fill="#0f172a">Transit</text>'
        f'<circle cx="{lx + 168}" cy="{ly + 10}" r="2.2" fill="#94a3b8"/>'
        f'<text x="{lx + 174}" y="{ly + 13}" font-size="8.5" fill="#0f172a">Other barrier</text></g>'
    )

    parts.append("</svg>")
    return "\n".join(parts)


def render_html_report(report: CityReport) -> str:
    """Render a complete one-page printable HTML report for a city."""
    city = html.escape(report.city_name)
    map_svg = render_map_svg(report.map_snapshot, report.city_name)

    repair_rows: list[str] = []
    for r in report.top_repairs:
        barrier_text = BARRIER_LABELS.get(r.barrier_type, r.barrier_type)
        sev_text = str(r.severity) if r.severity is not None else "—"
        repair_rows.append(
            "<tr>"
            f'<td class="num">#{r.rank}</td>'
            f"<td>{html.escape(r.repair_label)}</td>"
            f"<td>{html.escape(barrier_text)}</td>"
            f'<td class="num">{html.escape(sev_text)}</td>'
            f'<td class="mono">{r.lat:.5f}, {r.lon:.5f}</td>'
            f'<td class="num strong">{format_usd(r.typical_cost_usd)}</td>'
            f'<td class="num">{format_usd(r.low_cost_usd)}–{format_usd(r.high_cost_usd)}</td>'
            "</tr>"
        )

    source_items = [
        "<li>"
        f'<span class="tier">{html.escape(src.tier)}</span> '
        f'<a href="{html.escape(src.url)}">{html.escape(src.name)}</a> '
        f'<span class="url">({html.escape(src.url)})</span>'
        "</li>"
        for src in report.cost_sources
    ]

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{city} — One-Page Accessibility Repair Report</title>
<style>
  @page {{
    size: letter portrait;
    margin: 0.4in;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 16px;
    background: #f1f5f9;
    color: #0f172a;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-size: 11px;
    line-height: 1.35;
  }}
  .page {{
    max-width: 7.7in;
    margin: 0 auto;
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 18px 20px;
  }}
  .header {{
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 8px;
    margin-bottom: 10px;
    gap: 12px;
  }}
  h1 {{ margin: 0; font-size: 18px; line-height: 1.2; }}
  .subtitle {{ margin: 2px 0 0; color: #334155; font-size: 10.5px; }}
  .badge {{
    display: inline-block;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #f59e0b;
    border-radius: 999px;
    padding: 1px 7px;
    font-size: 9.5px;
    font-weight: 600;
    margin-left: 6px;
    vertical-align: middle;
  }}
  .actions {{ display: flex; gap: 8px; align-items: center; }}
  .print-btn {{
    background: #0f172a;
    color: #ffffff;
    border: none;
    border-radius: 4px;
    padding: 6px 12px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }}
  .kpis {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 10px;
  }}
  .kpi {{
    border: 1px solid #cbd5e1;
    border-radius: 4px;
    padding: 6px 8px;
    background: #f8fafc;
  }}
  .kpi-label {{ font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }}
  .kpi-value {{ font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px; }}
  figure {{ margin: 0 0 10px; }}
  .map-svg {{ width: 100%; height: auto; display: block; }}
  figcaption {{ font-size: 9.5px; color: #475569; margin-top: 3px; }}
  h2 {{ font-size: 12px; margin: 8px 0 5px; border-bottom: 1px solid #e2e8f0; padding-bottom: 2px; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 10px; }}
  th, td {{ border-bottom: 1px solid #e2e8f0; padding: 3.5px 5px; text-align: left; }}
  th {{ background: #f8fafc; font-weight: 700; color: #1e293b; }}
  td.num, th.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
  td.mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: #334155; }}
  td.strong {{ font-weight: 700; }}
  tfoot td {{ border-top: 1.5px solid #0f172a; border-bottom: none; font-weight: 700; background: #f8fafc; }}
  .sources {{ margin: 4px 0 0; padding-left: 16px; font-size: 9px; color: #334155; }}
  .sources li {{ margin-bottom: 2px; }}
  .sources a {{ color: #1d4ed8; text-decoration: underline; }}
  .tier {{
    display: inline-block;
    font-weight: 700;
    text-transform: uppercase;
    font-size: 8px;
    color: #0f172a;
    background: #e2e8f0;
    border-radius: 3px;
    padding: 0 4px;
    margin-right: 3px;
  }}
  .url {{ color: #64748b; word-break: break-all; }}
  .disclaimer {{
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid #cbd5e1;
    font-size: 8.8px;
    color: #475569;
  }}
  @media print {{
    body {{ background: #ffffff; padding: 0; }}
    .page {{ border: none; border-radius: 0; padding: 0; max-width: none; }}
    .no-print {{ display: none !important; }}
    .page, figure, table, .sources {{ break-inside: avoid; }}
  }}
</style>
</head>
<body>
<main class="page">
  <header class="header">
    <div>
      <h1>{city} <span class="badge">Modeled Estimate</span></h1>
      <p class="subtitle">AccessForge AI &middot; One-Page Accessibility Repair Report &middot; Generated {html.escape(report.generated_date)}</p>
    </div>
    <div class="actions no-print">
      <button type="button" class="print-btn" onclick="window.print()">Print / Save as PDF</button>
    </div>
  </header>

  <section class="kpis" aria-label="Modeled summary metrics">
    <div class="kpi">
      <div class="kpi-label">Top Repairs</div>
      <div class="kpi-value">{len(report.top_repairs)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Modeled Cost</div>
      <div class="kpi-value">{format_usd(report.total_typical_usd)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Low–High Range</div>
      <div class="kpi-value">{format_usd(report.total_low_usd)}–{format_usd(report.total_high_usd)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Mapped Barriers</div>
      <div class="kpi-value">{report.total_mapped_barriers:,}</div>
    </div>
  </section>

  <figure>
    {map_svg}
    <figcaption>Focus-area street network snapshot. Numbered markers match the prioritized repair table below.</figcaption>
  </figure>

  <section aria-label="Top modeled repairs">
    <h2>Top Modeled Repairs</h2>
    <table>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Repair Type</th>
          <th>Barrier</th>
          <th class="num">Sev.</th>
          <th>Coordinates (Lat, Lon)</th>
          <th class="num">Typical Cost</th>
          <th class="num">Low–High Range</th>
        </tr>
      </thead>
      <tbody>
        {"".join(repair_rows)}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="5">Total Modeled Cost ({len(report.top_repairs)} repairs)</td>
          <td class="num">{format_usd(report.total_typical_usd)}</td>
          <td class="num">{format_usd(report.total_low_usd)}–{format_usd(report.total_high_usd)}</td>
        </tr>
      </tfoot>
    </table>
  </section>

  <section aria-label="Public cost sources">
    <h2>Verified Public Cost Sources</h2>
    <ul class="sources">
      {"".join(source_items)}
    </ul>
  </section>

  <footer class="disclaimer">
    <strong>Notice:</strong> {html.escape(report.disclaimer)}
  </footer>
</main>
</body>
</html>
"""
