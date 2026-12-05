"""Pure Python SVG generator for the Kasavana & Smith 4-Quadrant Menu Map."""

from __future__ import annotations

import html
import math
from typing import Any

QUADRANT_COLORS = {
    "Star": {"fill": "#15803d", "bg": "rgba(220, 252, 231, 0.42)"},
    "Plowhorse": {"fill": "#b45309", "bg": "rgba(254, 243, 199, 0.42)"},
    "Puzzle": {"fill": "#1d4ed8", "bg": "rgba(219, 234, 254, 0.42)"},
    "Dog": {"fill": "#b91c1c", "bg": "rgba(254, 226, 226, 0.42)"},
}


def _overlaps(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> bool:
    return a[0] < b[2] and a[2] > b[0] and a[1] < b[3] and a[3] > b[1]


def render_matrix_svg(
    items: list[dict[str, Any]],
    summary: dict[str, Any],
    selected_item_id: int | None = None,
    quadrant_filter: str = "All",
    show_labels: bool = True,
) -> str:
    """Render an interactive 4-quadrant SVG scatter plot in pure Python."""
    width, height = 720, 430
    pad_top, pad_right, pad_bottom, pad_left = 28, 28, 52, 64
    plot_w = width - pad_left - pad_right
    plot_h = height - pad_top - pad_bottom

    units_list = [float(i["unitsSold"]) for i in items]
    cm_list = [float(i["contributionMargin"]) for i in items]

    max_u = max(units_list + [float(summary["popularityThresholdUnits"]) * 1.4, 100.0])
    max_cm = max(cm_list + [float(summary["weightedAvgCm"]) * 1.3, 120.0])
    min_cm = min(cm_list + [0.0])

    x_max = math.ceil((max_u * 1.12) / 50.0) * 50.0
    y_min = math.floor(min_cm / 20.0) * 20.0 if min_cm < 0 else 0.0
    y_max = math.ceil((max_cm * 1.15) / 25.0) * 25.0

    def x_scale(u: float) -> float:
        return pad_left + (max(0.0, u) / (x_max or 1.0)) * plot_w

    def y_scale(cm: float) -> float:
        return pad_top + plot_h - ((cm - y_min) / ((y_max - y_min) or 1.0)) * plot_h

    x_thresh = x_scale(float(summary["popularityThresholdUnits"]))
    y_thresh = y_scale(float(summary["weightedAvgCm"]))

    parts: list[str] = [
        f'<svg viewBox="0 0 {width} {height}" class="scatter-svg" role="img" '
        'aria-label="Kasavana and Smith 4-Quadrant Menu Engineering Scatter Plot">',
        f'<rect x="{pad_left}" y="{pad_top}" width="{max(0.0, x_thresh - pad_left):.1f}" '
        f'height="{max(0.0, y_thresh - pad_top):.1f}" fill="{QUADRANT_COLORS["Puzzle"]["bg"]}" />',
        f'<rect x="{x_thresh:.1f}" y="{pad_top}" width="{max(0.0, pad_left + plot_w - x_thresh):.1f}" '
        f'height="{max(0.0, y_thresh - pad_top):.1f}" fill="{QUADRANT_COLORS["Star"]["bg"]}" />',
        f'<rect x="{pad_left}" y="{y_thresh:.1f}" width="{max(0.0, x_thresh - pad_left):.1f}" '
        f'height="{max(0.0, pad_top + plot_h - y_thresh):.1f}" fill="{QUADRANT_COLORS["Dog"]["bg"]}" />',
        f'<rect x="{x_thresh:.1f}" y="{y_thresh:.1f}" width="{max(0.0, pad_left + plot_w - x_thresh):.1f}" '
        f'height="{max(0.0, pad_top + plot_h - y_thresh):.1f}" fill="{QUADRANT_COLORS["Plowhorse"]["bg"]}" />',
    ]

    for t in (0.0, 0.25, 0.5, 0.75, 1.0):
        xt = round(x_max * t)
        xp = x_scale(xt)
        parts.append(
            f'<line x1="{xp:.1f}" y1="{pad_top}" x2="{xp:.1f}" y2="{pad_top + plot_h}" stroke="rgba(30,25,21,0.08)" />'
            f'<text x="{xp:.1f}" y="{pad_top + plot_h + 18}" text-anchor="middle" font-size="11" fill="#655b52" class="mono">{xt}</text>'
        )

        yt = round(y_min + (y_max - y_min) * t)
        yp = y_scale(yt)
        parts.append(
            f'<line x1="{pad_left}" y1="{yp:.1f}" x2="{pad_left + plot_w}" y2="{yp:.1f}" stroke="rgba(30,25,21,0.08)" />'
            f'<text x="{pad_left - 10}" y="{yp + 4:.1f}" text-anchor="end" font-size="11" fill="#655b52" class="mono">₹{yt}</text>'
        )

    # Quadrant labels
    parts.extend(
        [
            f'<text x="{pad_left + 10}" y="{pad_top + 18}" font-size="11" font-weight="700" fill="{QUADRANT_COLORS["Puzzle"]["fill"]}" opacity="0.85">PUZZLES (Promote)</text>',
            f'<text x="{pad_left + plot_w - 10}" y="{pad_top + 18}" text-anchor="end" font-size="11" font-weight="700" fill="{QUADRANT_COLORS["Star"]["fill"]}" opacity="0.85">STARS (Feature)</text>',
            f'<text x="{pad_left + 10}" y="{pad_top + plot_h - 10}" font-size="11" font-weight="700" fill="{QUADRANT_COLORS["Dog"]["fill"]}" opacity="0.85">DOGS (Rework / Cut)</text>',
            f'<text x="{pad_left + plot_w - 10}" y="{pad_top + plot_h - 10}" text-anchor="end" font-size="11" font-weight="700" fill="{QUADRANT_COLORS["Plowhorse"]["fill"]}" opacity="0.85">PLOWHORSES (Re-price / Bundle)</text>',
        ]
    )

    # Threshold crosshairs and badges
    parts.extend(
        [
            f'<line x1="{x_thresh:.1f}" y1="{pad_top}" x2="{x_thresh:.1f}" y2="{pad_top + plot_h}" stroke="#4b423b" stroke-width="1.5" stroke-dasharray="5 4" />',
            f'<line x1="{pad_left}" y1="{y_thresh:.1f}" x2="{pad_left + plot_w}" y2="{y_thresh:.1f}" stroke="#4b423b" stroke-width="1.5" stroke-dasharray="5 4" />',
            f'<rect x="{x_thresh - 34:.1f}" y="{pad_top - 18}" width="68" height="16" rx="4" fill="#1e1915" />',
            f'<text x="{x_thresh:.1f}" y="{pad_top - 7}" text-anchor="middle" font-size="10" fill="#fff" class="mono">{round(summary["popularityThresholdUnits"])} u</text>',
            f'<rect x="{pad_left + plot_w - 62:.1f}" y="{y_thresh - 9:.1f}" width="60" height="17" rx="4" fill="#1e1915" />',
            f'<text x="{pad_left + plot_w - 32:.1f}" y="{y_thresh + 3:.1f}" text-anchor="middle" font-size="10" fill="#fff" class="mono">₹{summary["weightedAvgCm"]:.0f}</text>',
            f'<rect x="{pad_left}" y="{pad_top}" width="{plot_w}" height="{plot_h}" fill="none" stroke="rgba(30,25,21,0.22)" />',
            f'<text x="{pad_left + plot_w / 2:.1f}" y="{height - 10}" text-anchor="middle" font-size="12" font-weight="600" fill="#4b423b">Popularity (Monthly Units Sold) →</text>',
            f'<text x="18" y="{pad_top + plot_h / 2:.1f}" text-anchor="middle" font-size="12" font-weight="600" fill="#4b423b" transform="rotate(-90, 18, {pad_top + plot_h / 2:.1f})">Unit Contribution Margin (₹) →</text>',
        ]
    )

    # Collision-avoiding label placement
    point_centers = [
        (i["id"], x_scale(float(i["unitsSold"])), y_scale(float(i["contributionMargin"])))
        for i in items
    ]
    placed_boxes: list[tuple[float, float, float, float]] = []
    placements: dict[int, tuple[float, float, str]] = {}

    for item in sorted(items, key=lambda x: x["unitsSold"], reverse=True):
        cx = x_scale(float(item["unitsSold"]))
        cy = y_scale(float(item["contributionMargin"]))
        est_w = max(46.0, len(item["name"]) * 6.3)

        candidates = [
            (cx + 11, cy + 4, "start", (cx + 10, cy - 8, cx + 12 + est_w, cy + 6)),
            (cx - 11, cy + 4, "end", (cx - 12 - est_w, cy - 8, cx - 10, cy + 6)),
            (cx, cy - 13, "middle", (cx - est_w / 2, cy - 25, cx + est_w / 2, cy - 11)),
            (cx, cy + 20, "middle", (cx - est_w / 2, cy + 8, cx + est_w / 2, cy + 22)),
        ]

        chosen = candidates[0]
        best_score = float("inf")
        for cand in candidates:
            box = cand[3]
            score = 0
            if box[0] < pad_left + 4:
                score += 200
            if box[2] > pad_left + plot_w - 4:
                score += 200
            if box[1] < pad_top + 16:
                score += 120
            if box[3] > pad_top + plot_h - 16:
                score += 120

            for pid, px, py in point_centers:
                if pid == item["id"]:
                    continue
                if _overlaps(box, (px - 10, py - 10, px + 10, py + 10)):
                    score += 100

            for prev in placed_boxes:
                if _overlaps(box, prev):
                    score += 80

            if score < best_score:
                best_score = score
                chosen = cand
                if score == 0:
                    break

        placed_boxes.append(chosen[3])
        placements[item["id"]] = (chosen[0], chosen[1], chosen[2])

    for item in items:
        cx = x_scale(float(item["unitsSold"]))
        cy = y_scale(float(item["contributionMargin"]))
        color = QUADRANT_COLORS.get(item["quadrant"], {}).get("fill", "#1e1915")
        is_selected = item["id"] == selected_item_id
        dimmed = quadrant_filter != "All" and item["quadrant"] != quadrant_filter
        opacity = "0.22" if dimmed else "1"
        r = 9 if is_selected else 7
        safe_name = html.escape(item["name"])
        safe_action = html.escape(item["action"])

        parts.append(
            f'<g class="chart-point" data-item-id="{item["id"]}" '
            f'data-name="{safe_name}" data-quadrant="{item["quadrant"]}" '
            f'data-price="{item["sellingPrice"]}" data-cost="{item["recipeCost"]:.1f}" '
            f'data-cm="{item["contributionMargin"]:.1f}" data-margin="{item["marginPct"]:.1f}" '
            f'data-units="{item["unitsSold"]}" data-action="{safe_action}" '
            f'style="cursor:pointer;opacity:{opacity}">'
        )
        if is_selected:
            parts.append(
                f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="14" fill="none" stroke="{color}" stroke-width="2" opacity="0.55" />'
            )
        if item["category"] == "Beverage":
            parts.append(
                f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{color}" stroke="#fff" stroke-width="2" />'
            )
        else:
            parts.append(
                f'<rect x="{cx - r:.1f}" y="{cy - r:.1f}" width="{r * 2}" height="{r * 2}" '
                f'rx="3" fill="{color}" stroke="#fff" stroke-width="2" transform="rotate(45, {cx:.1f}, {cy:.1f})" />'
            )

        if (show_labels or is_selected) and not dimmed:
            lx, ly, anchor = placements[item["id"]]
            weight = "700" if is_selected else "500"
            parts.append(
                f'<text x="{lx:.1f}" y="{ly:.1f}" text-anchor="{anchor}" font-size="11" '
                f'font-weight="{weight}" fill="#1e1915" '
                'style="paint-order:stroke;stroke:rgba(255,255,255,0.9);stroke-width:3">'
                f'{safe_name}</text>'
            )
        parts.append("</g>")

    parts.append("</svg>")
    return "".join(parts)
