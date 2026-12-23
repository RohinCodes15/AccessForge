"""Pure-Python single-page PDF 1.4 generator with vector map snapshot and cost tables."""

from __future__ import annotations

import math

from .render_html import compute_scale_bar, format_usd
from .report_data import BARRIER_LABELS, CityReport, MapSnapshotData

PAGE_WIDTH = 612.0
PAGE_HEIGHT = 792.0
MARGIN = 32.0
CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN
CIRCLE_KAPPA = 0.5522847498


def _pdf_ascii(text: str) -> str:
    """Normalize Unicode punctuation to ASCII and escape PDF string delimiters."""
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u00b7": "|",
        "\u2022": "*",
    }
    cleaned = text
    for src, dst in replacements.items():
        cleaned = cleaned.replace(src, dst)
    ascii_only = cleaned.encode("ascii", "replace").decode("ascii")
    return ascii_only.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _truncate(text: str, max_chars: int) -> str:
    if len(text) <= max_chars:
        return text
    return text[: max(1, max_chars - 3)].rstrip() + "..."


def _text_cmd(
    x: float,
    y: float,
    text: str,
    font: str = "F1",
    size: float = 9.0,
    rgb: tuple[float, float, float] = (0.06, 0.09, 0.16),
) -> str:
    r, g, b = rgb
    return f"BT /{font} {size:.1f} Tf {r:.3f} {g:.3f} {b:.3f} rg {x:.1f} {y:.1f} Td ({_pdf_ascii(text)}) Tj ET"


def _circle_path(cx: float, cy: float, r: float) -> str:
    k = r * CIRCLE_KAPPA
    return (
        f"{cx + r:.1f} {cy:.1f} m "
        f"{cx + r:.1f} {cy + k:.1f} {cx + k:.1f} {cy + r:.1f} {cx:.1f} {cy + r:.1f} c "
        f"{cx - k:.1f} {cy + r:.1f} {cx - r:.1f} {cy + k:.1f} {cx - r:.1f} {cy:.1f} c "
        f"{cx - r:.1f} {cy - k:.1f} {cx - k:.1f} {cy - r:.1f} {cx:.1f} {cy - r:.1f} c "
        f"{cx + k:.1f} {cy - r:.1f} {cx + r:.1f} {cy - k:.1f} {cx + r:.1f} {cy:.1f} c"
    )


def _draw_map_snapshot(
    snapshot: MapSnapshotData, box_x: float, box_y: float, box_w: float, box_h: float
) -> list[str]:
    """Draw a vector map snapshot inside (box_x, box_y, box_w, box_h) in PDF coordinates."""
    cmds: list[str] = [
        "q",
        f"0.973 0.980 0.988 rg 0.796 0.835 0.882 RG 0.8 w {box_x:.1f} {box_y:.1f} {box_w:.1f} {box_h:.1f} re B",
        f"{box_x + 1:.1f} {box_y + 1:.1f} {box_w - 2:.1f} {box_h - 2:.1f} re W n",
    ]

    min_lon, min_lat, max_lon, max_lat = snapshot.bbox
    mid_lat = (min_lat + max_lat) / 2.0
    cos_lat = max(0.1, math.cos(math.radians(mid_lat)))
    span_x = max(1e-6, (max_lon - min_lon) * cos_lat)
    span_y = max(1e-6, max_lat - min_lat)
    pad = 12.0
    inner_w = box_w - 2 * pad
    inner_h = box_h - 2 * pad
    scale = min(inner_w / span_x, inner_h / span_y)
    drawn_w = span_x * scale
    drawn_h = span_y * scale
    off_x = box_x + pad + (inner_w - drawn_w) / 2.0
    off_y = box_y + pad + (inner_h - drawn_h) / 2.0

    def project(lon: float, lat: float) -> tuple[float, float]:
        px = off_x + (lon - min_lon) * cos_lat * scale
        py = off_y + (lat - min_lat) * scale
        return px, py

    # Streets
    if snapshot.streets:
        cmds.append("0.780 0.820 0.870 RG 0.6 w")
        for line in snapshot.streets:
            if len(line) < 2:
                continue
            x0, y0 = project(line[0][0], line[0][1])
            seg = [f"{x0:.1f} {y0:.1f} m"]
            for pt in line[1:]:
                xi, yi = project(pt[0], pt[1])
                seg.append(f"{xi:.1f} {yi:.1f} l")
            seg.append("S")
            cmds.append(" ".join(seg))

    # Background mapped barriers
    if snapshot.barriers:
        cmds.append("0.580 0.639 0.722 rg")
        for lon, lat in snapshot.barriers:
            px, py = project(lon, lat)
            cmds.append(f"{px - 1.1:.1f} {py - 1.1:.1f} 2.2 2.2 re f")

    # Destinations (clinic squares, transit diamonds)
    for lon, lat, cat in snapshot.destinations:
        px, py = project(lon, lat)
        if cat == "healthcare":
            cmds.append(f"0.059 0.463 0.431 rg 1 1 1 RG 0.6 w {px - 2.5:.1f} {py - 2.5:.1f} 5.0 5.0 re B")
        elif cat == "transit":
            cmds.append(
                "0.114 0.306 0.847 rg 1 1 1 RG 0.6 w "
                f"{px:.1f} {py + 3.0:.1f} m {px + 3.0:.1f} {py:.1f} l "
                f"{px:.1f} {py - 3.0:.1f} l {px - 3.0:.1f} {py:.1f} l h B"
            )

    # Top repair markers (numbered red circles)
    for repair in snapshot.repairs:
        px, py = project(repair.lon, repair.lat)
        cmds.append(f"0.725 0.110 0.110 rg 1 1 1 RG 1.0 w {_circle_path(px, py, 6.2)} B")
        label = str(repair.rank)
        dx = 2.0 if len(label) == 1 else 3.8
        cmds.append(_text_cmd(px - dx, py - 2.5, label, font="F2", size=7.0, rgb=(1.0, 1.0, 1.0)))

    # Scale bar (bottom-left)
    bar_px, bar_label = compute_scale_bar(snapshot.bbox, max(120.0, drawn_w))
    sb_x, sb_y = box_x + 8.0, box_y + 8.0
    cmds.append(
        f"1 1 1 rg 0.796 0.835 0.882 RG 0.5 w {sb_x - 3:.1f} {sb_y - 2:.1f} {bar_px + 38:.1f} 13 re B"
    )
    cmds.append(
        f"0.06 0.09 0.16 RG 1.4 w {sb_x:.1f} {sb_y + 3.5:.1f} m {sb_x + bar_px:.1f} {sb_y + 3.5:.1f} l S"
    )
    cmds.append(_text_cmd(sb_x + bar_px + 4.0, sb_y + 1.5, bar_label, font="F1", size=7.0))

    # Legend (bottom-right)
    leg_w = 192.0
    leg_x = box_x + box_w - leg_w - 8.0
    leg_y = box_y + 6.0
    cmds.append(
        f"1 1 1 rg 0.796 0.835 0.882 RG 0.5 w {leg_x:.1f} {leg_y:.1f} {leg_w:.1f} 14 re B"
    )
    cmds.append(f"0.725 0.110 0.110 rg {_circle_path(leg_x + 9, leg_y + 7, 3.2)} f")
    cmds.append(_text_cmd(leg_x + 15, leg_y + 4.5, "Top repair", font="F1", size=6.8))
    cmds.append(f"0.059 0.463 0.431 rg {leg_x + 56:.1f} {leg_y + 4.5:.1f} 5 5 re f")
    cmds.append(_text_cmd(leg_x + 64, leg_y + 4.5, "Clinic", font="F1", size=6.8))
    cmds.append(
        f"0.114 0.306 0.847 rg {leg_x + 93:.1f} {leg_y + 10:.1f} m {leg_x + 96:.1f} {leg_y + 7:.1f} l "
        f"{leg_x + 93:.1f} {leg_y + 4:.1f} l {leg_x + 90:.1f} {leg_y + 7:.1f} l h f"
    )
    cmds.append(_text_cmd(leg_x + 99, leg_y + 4.5, "Transit", font="F1", size=6.8))
    cmds.append(f"0.580 0.639 0.722 rg {leg_x + 131:.1f} {leg_y + 5.5:.1f} 3 3 re f")
    cmds.append(_text_cmd(leg_x + 137, leg_y + 4.5, "Other barrier", font="F1", size=6.8))

    cmds.append("Q")
    return cmds


def _wrap_text(text: str, max_chars: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur: list[str] = []
    for word in words:
        trial = " ".join([*cur, word])
        if len(trial) <= max_chars or not cur:
            cur.append(word)
        else:
            lines.append(" ".join(cur))
            cur = [word]
    if cur:
        lines.append(" ".join(cur))
    return lines


def _build_content_stream(report: CityReport) -> bytes:
    cmds: list[str] = []
    y = PAGE_HEIGHT - MARGIN

    # Header
    cmds.append(_text_cmd(MARGIN, y - 14, f"{report.city_name} - Accessibility Repair Report", font="F2", size=14.5))
    cmds.append(
        _text_cmd(
            MARGIN,
            y - 26,
            f"AccessForge AI | Modeled Planning Estimate | Generated {report.generated_date}",
            font="F1",
            size=8.5,
            rgb=(0.25, 0.32, 0.42),
        )
    )
    cmds.append(f"0.06 0.09 0.16 RG 1.2 w {MARGIN:.1f} {y - 32:.1f} m {PAGE_WIDTH - MARGIN:.1f} {y - 32:.1f} l S")
    y -= 40

    # 4 KPI cards
    kpi_h = 32.0
    kpi_gap = 8.0
    kpi_w = (CONTENT_WIDTH - 3 * kpi_gap) / 4.0
    kpis = [
        ("TOP REPAIRS", str(len(report.top_repairs))),
        ("TOTAL MODELED COST", format_usd(report.total_typical_usd)),
        ("LOW-HIGH RANGE", f"{format_usd(report.total_low_usd)} - {format_usd(report.total_high_usd)}"),
        ("MAPPED BARRIERS", f"{report.total_mapped_barriers:,}"),
    ]
    for idx, (label, val) in enumerate(kpis):
        kx = MARGIN + idx * (kpi_w + kpi_gap)
        ky = y - kpi_h
        cmds.append(f"0.973 0.980 0.988 rg 0.796 0.835 0.882 RG 0.6 w {kx:.1f} {ky:.1f} {kpi_w:.1f} {kpi_h:.1f} re B")
        cmds.append(_text_cmd(kx + 6, ky + 20, label, font="F2", size=6.5, rgb=(0.28, 0.34, 0.42)))
        cmds.append(_text_cmd(kx + 6, ky + 7, val, font="F2", size=10.5))
    y -= kpi_h + 10

    # Vector map snapshot
    map_h = 185.0
    cmds.extend(_draw_map_snapshot(report.map_snapshot, MARGIN, y - map_h, CONTENT_WIDTH, map_h))
    y -= map_h + 10
    cmds.append(
        _text_cmd(
            MARGIN,
            y,
            "Map snapshot: focus-area streets, mapped barriers, clinics, transit stops, and numbered top modeled repairs.",
            font="F1",
            size=7.5,
            rgb=(0.30, 0.36, 0.45),
        )
    )
    y -= 14

    # Top Repairs Table
    cmds.append(_text_cmd(MARGIN, y, "Top Modeled Repairs", font="F2", size=10.5))
    y -= 5
    cmds.append(f"0.85 0.88 0.92 RG 0.6 w {MARGIN:.1f} {y:.1f} m {PAGE_WIDTH - MARGIN:.1f} {y:.1f} l S")
    y -= 13

    col_x = [MARGIN + 2, MARGIN + 24, MARGIN + 178, MARGIN + 275, MARGIN + 302, MARGIN + 402, MARGIN + 462]
    headers = ["#", "Repair Type", "Barrier", "Sev", "Lat, Lon", "Typical", "Low-High"]
    cmds.append(f"0.96 0.97 0.98 rg {MARGIN:.1f} {y - 3:.1f} {CONTENT_WIDTH:.1f} 13 re f")
    for cx, title in zip(col_x, headers):
        cmds.append(_text_cmd(cx, y, title, font="F2", size=7.8))
    y -= 13

    row_h = 12.2
    for repair in report.top_repairs:
        b_label = BARRIER_LABELS.get(repair.barrier_type, repair.barrier_type)
        sev_s = str(repair.severity) if repair.severity is not None else "-"
        coords_s = f"{repair.lat:.5f}, {repair.lon:.5f}"
        rng_s = f"{format_usd(repair.low_cost_usd)}-{format_usd(repair.high_cost_usd)}"
        vals = [
            f"#{repair.rank}",
            _truncate(repair.repair_label, 33),
            _truncate(b_label, 20),
            sev_s,
            coords_s,
            format_usd(repair.typical_cost_usd),
            rng_s,
        ]
        for idx, (cx, val) in enumerate(zip(col_x, vals)):
            font = "F2" if idx == 5 else "F1"
            cmds.append(_text_cmd(cx, y, val, font=font, size=7.5))
        cmds.append(f"0.90 0.92 0.95 RG 0.4 w {MARGIN:.1f} {y - 3:.1f} m {PAGE_WIDTH - MARGIN:.1f} {y - 3:.1f} l S")
        y -= row_h

    # Total row
    cmds.append(f"0.95 0.96 0.98 rg {MARGIN:.1f} {y - 3:.1f} {CONTENT_WIDTH:.1f} 13 re f")
    cmds.append(f"0.06 0.09 0.16 RG 0.8 w {MARGIN:.1f} {y + 10:.1f} m {PAGE_WIDTH - MARGIN:.1f} {y + 10:.1f} l S")
    cmds.append(_text_cmd(col_x[0], y, f"Total Modeled Cost ({len(report.top_repairs)} repairs)", font="F2", size=7.8))
    cmds.append(_text_cmd(col_x[5], y, format_usd(report.total_typical_usd), font="F2", size=7.8))
    cmds.append(
        _text_cmd(
            col_x[6],
            y,
            f"{format_usd(report.total_low_usd)}-{format_usd(report.total_high_usd)}",
            font="F2",
            size=7.8,
        )
    )
    y -= 18

    # Cost sources section
    cmds.append(_text_cmd(MARGIN, y, "Verified Public Cost Sources", font="F2", size=9.8))
    y -= 4
    cmds.append(f"0.85 0.88 0.92 RG 0.6 w {MARGIN:.1f} {y:.1f} m {PAGE_WIDTH - MARGIN:.1f} {y:.1f} l S")
    y -= 10

    min_y_for_sources = MARGIN + 34.0
    # One document prices several items: list its entries together and print its address once.
    first_seen = [src.url for src in report.cost_sources]
    ordered = sorted(report.cost_sources, key=lambda src: first_seen.index(src.url))
    for index, src in enumerate(ordered):
        if y < min_y_for_sources:
            break
        line1 = f"[{src.tier.upper()}] {_truncate(src.name, 102)}"
        cmds.append(_text_cmd(MARGIN + 2, y, line1, font="F1", size=6.8))
        y -= 8.2
        is_last_of_document = index + 1 == len(ordered) or ordered[index + 1].url != src.url
        if is_last_of_document and y >= min_y_for_sources:
            cmds.append(
                _text_cmd(
                    MARGIN + 10,
                    y,
                    _truncate(src.url, 112),
                    font="F1",
                    size=6.3,
                    rgb=(0.11, 0.30, 0.78),
                )
            )
            y -= 8.5

    # Footer disclaimer anchored at bottom margin
    foot_y = MARGIN + 18.0
    cmds.append(f"0.796 0.835 0.882 RG 0.6 w {MARGIN:.1f} {foot_y + 8:.1f} m {PAGE_WIDTH - MARGIN:.1f} {foot_y + 8:.1f} l S")
    for idx, line in enumerate(_wrap_text(f"Notice: {report.disclaimer}", 118)[:2]):
        cmds.append(
            _text_cmd(
                MARGIN,
                foot_y - idx * 8.5,
                line,
                font="F1",
                size=6.8,
                rgb=(0.30, 0.36, 0.45),
            )
        )

    return ("\n".join(cmds) + "\n").encode("ascii")


def render_pdf_report(report: CityReport) -> bytes:
    """Render a valid single-page PDF 1.4 document for the given CityReport."""
    content = _build_content_stream(report)
    objects: list[bytes] = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {int(PAGE_WIDTH)} {int(PAGE_HEIGHT)}] "
            "/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>"
        ).encode("ascii"),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
        b"<< /Length " + str(len(content)).encode("ascii") + b" >>\nstream\n" + content + b"endstream",
    ]

    buf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: list[int] = [0]
    for obj_num, body in enumerate(objects, start=1):
        offsets.append(len(buf))
        buf.extend(f"{obj_num} 0 obj\n".encode("ascii"))
        buf.extend(body)
        buf.extend(b"\nendobj\n")

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    buf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(buf)
