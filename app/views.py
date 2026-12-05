"""Pure Python HTML shell and server-rendered dashboard builder."""

from __future__ import annotations

import html
from typing import Any

from app.svg_chart import render_matrix_svg


def _fmt_inr(value: float) -> str:
    """Format an integer currency amount with Indian digit grouping (e.g. 7,32,275)."""
    n = round(float(value))
    sign = "-" if n < 0 else ""
    s = str(abs(n))
    if len(s) <= 3:
        return f"{sign}{s}"
    last3 = s[-3:]
    rest = s[:-3]
    groups = []
    while len(rest) > 2:
        groups.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        groups.append(rest)
    return f"{sign}{','.join(reversed(groups))},{last3}"


def render_dashboard_fragments(
    matrix_data: dict[str, Any],
    *,
    popularity_factor: float = 0.7,
    quadrant_filter: str = "All",
    selected_item_id: int | None = None,
    show_labels: bool = True,
    sort_key: str = "totalProfit",
    sort_dir: str = "desc",
) -> dict[str, str]:
    """Render HTML fragments in Python for the header KPI bar, Menu Map SVG, item detail, supplier costs, and ledger."""
    summary = matrix_data["summary"]
    settings = matrix_data["settings"]
    items = matrix_data["items"]
    ingredients = matrix_data["ingredients"]
    combos = matrix_data["combos"]

    if not items:
        selected = None
    else:
        selected = next((i for i in items if i["id"] == selected_item_id), items[0])
        selected_item_id = selected["id"]

    # Header + KPI Strip
    cafe_name = html.escape(settings["cafeName"])
    outlet_name = html.escape(settings["outletName"])
    period_label = html.escape(settings["periodLabel"])

    header_html = f"""
      <header class="top-header">
        <div>
          <div id="store-view-box">
            <div class="store-meta-row">
              <button type="button" class="store-tag" id="btn-edit-store" title="Edit café name, branch, or sales period">
                <span>{outlet_name}</span>
                <span aria-hidden="true">✎</span>
              </button>
              <span class="store-period mono" id="store-period-click">{period_label} · {summary["itemCount"]} active SKUs</span>
            </div>
            <h1 class="brand-title serif" id="store-title-click" title="Click to rename café">
              {cafe_name} — Menu Margin Ledger
            </h1>
            <p class="brand-subtitle">
              Kasavana &amp; Smith matrix · Popularity vs. unit margin after recipe &amp; packaging cost.
            </p>
          </div>
          <form class="store-edit-form hidden" id="store-edit-form">
            <input type="text" class="store-edit-input" name="cafeName" value="{cafe_name}" placeholder="Café name" style="width:210px;font-weight:600" />
            <input type="text" class="store-edit-input" name="outletName" value="{outlet_name}" placeholder="Branch / neighborhood" style="width:150px" />
            <input type="text" class="store-edit-input mono" name="periodLabel" value="{period_label}" placeholder="Period" style="width:135px" />
            <button type="submit" class="btn btn-primary">Save</button>
            <button type="button" class="btn" id="btn-cancel-store">Cancel</button>
          </form>
        </div>
        <div class="header-controls">
          <div class="segmented" title="Popularity threshold rule">
            <button type="button" class="factor-btn {'active' if abs(popularity_factor - 0.7) < 0.01 else ''}" data-factor="0.7">70% Rule</button>
            <button type="button" class="factor-btn {'active' if abs(popularity_factor - 1.0) < 0.01 else ''}" data-factor="1">100% Mean</button>
          </div>
          <button type="button" class="btn" id="btn-open-import">Import POS CSV</button>
          <button type="button" class="btn" id="btn-export-csv">Export CSV</button>
          <button type="button" class="btn btn-primary" id="btn-open-add">+ Add Item</button>
        </div>
      </header>

      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>Gross Sales</span><span class="mono">{_fmt_inr(summary["totalUnits"])} sold</span></div>
          <div class="kpi-value mono">₹{_fmt_inr(summary["totalRevenue"])}</div>
          <div class="kpi-sub">Avg item ₹{_fmt_inr(summary["avgItemPrice"])}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Net Menu Margin</span><span class="mono">{summary["overallMarginPct"]:.1f}%</span></div>
          <div class="kpi-value mono">₹{_fmt_inr(summary["totalProfit"])}</div>
          <div class="kpi-sub">COGS &amp; packaging ₹{_fmt_inr(summary["totalCost"])}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Weighted Avg CM</span><span class="mono">High-margin line</span></div>
          <div class="kpi-value mono">₹{summary["weightedAvgCm"]:.1f}</div>
          <div class="kpi-sub">Cutoff for Stars &amp; Puzzles</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Popularity Bar</span><span class="mono">{summary["popularityThresholdPct"]:.1f}% mix</span></div>
          <div class="kpi-value mono">{round(summary["popularityThresholdUnits"])} units</div>
          <div class="kpi-sub">
            {summary["quadrantCounts"]["Star"]} Stars · {summary["quadrantCounts"]["Plowhorse"]} Plowhorses ·
            {summary["quadrantCounts"]["Puzzle"]} Puzzles · {summary["quadrantCounts"]["Dog"]} Dogs
          </div>
        </div>
      </section>
    """

    # Filter Pills
    pill_parts = []
    for q in ("All", "Star", "Plowhorse", "Puzzle", "Dog"):
        active = "active" if quadrant_filter == q else ""
        count_badge = f'<span class="mono" style="font-size:11px">{summary["quadrantCounts"][q]}</span>' if q != "All" else ""
        pill_parts.append(
            f'<button type="button" class="pill filter-pill {active}" data-quadrant="{q}">{q} {count_badge}</button>'
        )

    # SVG scatter + selected detail banner
    svg_html = render_matrix_svg(
        items,
        summary,
        selected_item_id=selected_item_id,
        quadrant_filter=quadrant_filter,
        show_labels=show_labels,
    )

    detail_html = ""
    if selected:
        chips = "".join(
            f'<span class="mono" style="font-size:11.5px;background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:3px 8px">'
            f'{html.escape(ing["name"])}: {ing["quantity"]:g}{html.escape(ing["unit"])} (₹{ing["lineCost"]:.1f})</span>'
            for ing in selected["ingredients"]
        )
        detail_html = f"""
          <div class="detail-banner">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px">
              <div style="display:flex;align-items:center;gap:8px">
                <strong style="font-size:14.5px">{html.escape(selected["name"])}</strong>
                <span class="q-badge q-{selected["quadrant"]}">{selected["quadrant"]}</span>
                <span style="font-size:12px;color:var(--ink-subtle)">{selected["category"]}</span>
              </div>
              <div class="mono" style="font-size:12.5px">
                Price ₹{selected["sellingPrice"]:g} − Cost ₹{selected["recipeCost"]:.1f} =
                <strong>CM ₹{selected["contributionMargin"]:.1f}</strong> ({selected["marginPct"]:.1f}%)
              </div>
            </div>
            <p style="margin:6px 0 8px;font-size:12.5px;color:var(--ink-muted)">
              <strong>{html.escape(selected["action"])}:</strong> {html.escape(selected["recommendation"])}
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:6px">{chips}</div>
          </div>
        """

    # Supplier Costing Panel
    usage_counts: dict[int, int] = {}
    for item in items:
        for ing in item["ingredients"]:
            iid = ing["ingredientId"]
            usage_counts[iid] = usage_counts.get(iid, 0) + 1

    modified_count = sum(
        1 for ing in ingredients if abs(float(ing["unit_price"]) - float(ing["default_unit_price"])) > 0.0001
    )

    ing_rows_html = []
    for ing in ingredients:
        base = float(ing["default_unit_price"])
        cur = float(ing["unit_price"])
        pct_delta = ((cur - base) / base) * 100.0 if base > 0 else 0.0
        is_mod = abs(pct_delta) >= 0.1
        step = 0.005 if base < 0.2 else (0.01 if base < 1 else (0.25 if base < 15 else 1))
        min_p = max(step, round((base * 0.5) / step) * step)
        max_p = max(min_p + step * 10, round((base * 2.0) / step) * step)
        affected = usage_counts.get(ing["id"], 0)
        delta_badge = ""
        if is_mod:
            cls = "delta-up" if pct_delta > 0 else "delta-down"
            sign = "+" if pct_delta > 0 else ""
            delta_badge = f'<span class="delta-tag {cls} mono">{sign}{pct_delta:.0f}%</span>'

        ing_rows_html.append(
            f"""
            <div class="ingredient-row {'modified' if is_mod else ''}" data-ing-id="{ing["id"]}">
              <div class="ingredient-top">
                <div>
                  <div class="ingredient-name">{html.escape(ing["name"])}</div>
                  <div class="ingredient-meta">
                    {html.escape(ing["category"])} · Base {html.escape(ing["pack_label"])} · Used in {affected} {'item' if affected == 1 else 'items'}
                  </div>
                </div>
                {delta_badge}
              </div>
              <div class="ingredient-controls">
                <input type="range" class="ing-slider" data-ing-id="{ing["id"]}" min="{min_p:g}" max="{max_p:g}" step="{step:g}" value="{cur:g}" />
                <div style="display:flex;align-items:center;gap:4px">
                  <span style="font-size:12px;color:var(--ink-muted)">₹</span>
                  <input type="number" class="num-input ing-num" data-ing-id="{ing["id"]}" min="0" step="{step:g}" value="{cur:g}" />
                  <span style="font-size:11px;color:var(--ink-subtle)">/{html.escape(ing["unit"])}</span>
                </div>
              </div>
            </div>
            """
        )

    costing_html = f"""
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
        <p style="margin:0;font-size:12.5px;color:var(--ink-muted)">
          Drag a slider or type a vendor rate to see how milk, bean, or packaging hikes hit margins.
        </p>
        <button type="button" class="btn" id="btn-reset-ingredients" {'disabled style="opacity:0.5;flex-shrink:0"' if modified_count == 0 else 'style="flex-shrink:0"'}>
          Reset{f' ({modified_count})' if modified_count > 0 else ''}
        </button>
      </div>
      <div class="ingredient-list">{''.join(ing_rows_html)}</div>
    """

    # Menu Ledger Table
    filtered = items if quadrant_filter == "All" else [i for i in items if i["quadrant"] == quadrant_filter]
    valid_sort = sort_key if sort_key in ("name", "quadrant", "sellingPrice", "recipeCost", "contributionMargin", "marginPct", "unitsSold", "totalProfit") else "totalProfit"
    sorted_items = sorted(filtered, key=lambda x: x[valid_sort], reverse=(sort_dir == "desc"))

    table_rows = []
    for item in sorted_items:
        sel_cls = "selected-row" if item["id"] == selected_item_id else ""
        cost_delta_html = ""
        if abs(item["costDelta"]) >= 0.1:
            col = "var(--dog)" if item["costDelta"] > 0 else "var(--star)"
            sign = "+" if item["costDelta"] > 0 else ""
            cost_delta_html = f'<div style="font-size:10.5px;color:{col}">{sign}₹{item["costDelta"]:.1f}</div>'

        table_rows.append(
            f"""
            <tr class="ledger-row {sel_cls}" data-item-id="{item["id"]}">
              <td>
                <div style="font-weight:600">{html.escape(item["name"])}</div>
                <div style="font-size:11.5px;color:var(--ink-subtle)">{item["category"]}</div>
              </td>
              <td><span class="q-badge q-{item["quadrant"]}">{item["quadrant"]}</span></td>
              <td class="no-row-select">
                <input type="number" class="inline-edit-input edit-price" data-item-id="{item["id"]}" data-orig="{item["sellingPrice"]:g}" min="1" step="5" value="{item["sellingPrice"]:g}" />
              </td>
              <td class="mono">₹{item["recipeCost"]:.1f}{cost_delta_html}</td>
              <td class="mono" style="font-weight:600">₹{item["contributionMargin"]:.1f}</td>
              <td class="mono">{item["marginPct"]:.1f}%</td>
              <td class="no-row-select">
                <input type="number" class="inline-edit-input edit-units" data-item-id="{item["id"]}" data-orig="{item["unitsSold"]}" min="0" step="5" value="{item["unitsSold"]}" />
              </td>
              <td class="mono">₹{_fmt_inr(item["totalProfit"])}</td>
              <td style="max-width:260px;font-size:12px;color:var(--ink-muted)">
                <strong style="color:var(--ink)">{html.escape(item["action"])}:</strong> {html.escape(item["recommendation"])}
              </td>
              <td class="no-row-select">
                <button type="button" class="btn-ghost btn-del-item" data-item-id="{item["id"]}" data-name="{html.escape(item["name"])}" title="Delete {html.escape(item["name"])}" style="padding:5px;border-radius:6px;cursor:pointer">✕</button>
              </td>
            </tr>
            """
        )

    saved_combos_html = ""
    if combos:
        items_html = "".join(
            f"""
            <div class="saved-combo-item">
              <div>
                <div style="font-size:13px;font-weight:600">{html.escape(c["name"])}</div>
                <div style="font-size:11.5px;color:var(--ink-muted)">
                  {html.escape(c["beverage"]["name"])} + {html.escape(c["food"]["name"])} · {c["discountPct"]:g}% off →
                  <span class="mono">₹{c["bundlePrice"]:.0f} ({c["bundleMarginPct"]:.0f}% CM)</span>
                </div>
              </div>
              <button type="button" class="btn-ghost btn-del-combo" data-combo-id="{c["id"]}" title="Delete saved combo" style="padding:6px;border-radius:6px;cursor:pointer">✕</button>
            </div>
            """
            for c in combos
        )
        saved_combos_html = f'<div style="margin-top:14px"><div style="font-size:12px;font-weight:600;color:var(--ink-muted);margin-bottom:4px">Saved Combos ({len(combos)})</div>{items_html}</div>'

    return {
        "headerHtml": header_html,
        "filterPillsHtml": "".join(pill_parts),
        "svgHtml": svg_html,
        "detailHtml": detail_html,
        "costingHtml": costing_html,
        "tableRowsHtml": "".join(table_rows),
        "savedCombosHtml": saved_combos_html,
    }


def render_full_page(matrix_data: dict[str, Any]) -> str:
    """Render the complete HTML page with initial Python-rendered dashboard state."""
    fragments = render_dashboard_fragments(matrix_data)
    items = matrix_data["items"]
    ingredients = matrix_data["ingredients"]
    defaults = matrix_data["defaults"]

    beverages = [i for i in items if i["category"] == "Beverage"]
    foods = [i for i in items if i["category"] == "Food"]
    default_bev = next((b for b in beverages if b["name"] == "Americano"), beverages[0] if beverages else None)
    default_food = next((f for f in foods if f["name"] == "Classic Butter Croissant"), foods[0] if foods else None)

    bev_options = "".join(
        f'<option value="{b["id"]}" {"selected" if default_bev and b["id"] == default_bev["id"] else ""}>'
        f'{html.escape(b["name"])} (₹{b["sellingPrice"]:g} · {b["marginPct"]:.0f}% margin)</option>'
        for b in beverages
    )
    food_options = "".join(
        f'<option value="{f["id"]}" {"selected" if default_food and f["id"] == default_food["id"] else ""}>'
        f'{html.escape(f["name"])} (₹{f["sellingPrice"]:g} · {f["marginPct"]:.0f}% margin)</option>'
        for f in foods
    )
    ing_options = "".join(
        f'<option value="{i["id"]}" data-unit="{html.escape(i["unit"])}" data-price="{i["unit_price"]}">'
        f'{html.escape(i["name"])} (₹{i["unit_price"]:g}/{html.escape(i["unit"])})</option>'
        for i in ingredients
    )

    return f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{html.escape(matrix_data["settings"]["cafeName"])} — Menu Margin Ledger</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="/static/styles.css" />
  </head>
  <body>
    <div class="app-shell">
      <div id="header-container">{fragments["headerHtml"]}</div>

      <div id="error-banner" class="error-banner hidden"></div>

      <div class="workspace-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Menu Map</h2>
              <p class="card-subtitle">Units sold vs. unit margin (₹)</p>
            </div>
            <div class="filter-pills" id="filter-pills">{fragments["filterPillsHtml"]}</div>
          </div>
          <div class="card-body">
            <div class="scatter-wrap">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <span style="font-size:12px;color:var(--ink-muted)">Click any point to inspect its recipe &amp; pricing action</span>
                <label style="font-size:12px;color:var(--ink-muted);display:inline-flex;align-items:center;gap:6px;cursor:pointer">
                  <input type="checkbox" id="toggle-labels" checked />
                  Show item labels
                </label>
              </div>
              <div id="svg-container">{fragments["svgHtml"]}</div>
              <div id="chart-tooltip" class="chart-tooltip hidden"></div>
              <div class="scatter-legend">
                <div class="legend-group">
                  <span class="legend-item"><span class="dot-swatch" style="background:#15803d"></span>Star</span>
                  <span class="legend-item"><span class="dot-swatch" style="background:#b45309"></span>Plowhorse</span>
                  <span class="legend-item"><span class="dot-swatch" style="background:#1d4ed8"></span>Puzzle</span>
                  <span class="legend-item"><span class="dot-swatch" style="background:#b91c1c"></span>Dog</span>
                </div>
                <div class="legend-group"><span>● Beverage</span><span>◆ Food</span></div>
              </div>
            </div>
            <div id="detail-container">{fragments["detailHtml"]}</div>
          </div>
        </div>

        <div class="card">
          <div class="side-tabs">
            <button type="button" class="side-tab active" data-tab="costing">Supplier Costs</button>
            <button type="button" class="side-tab" data-tab="combos">Combo Tester</button>
          </div>
          <div class="card-body">
            <div id="panel-costing">{fragments["costingHtml"]}</div>
            <div id="panel-combos" class="hidden">
              <p style="margin:0 0 12px;font-size:12.5px;color:var(--ink-muted)">
                Bundle a high-margin drink with a food item to test discounts and check ticket lift.
              </p>
              <div class="form-grid">
                <div class="field"><label for="combo-bev">Beverage</label><select id="combo-bev">{bev_options}</select></div>
                <div class="field"><label for="combo-food">Food Item</label><select id="combo-food">{food_options}</select></div>
                <div class="field"><label for="combo-disc">Bundle Discount (<span id="combo-disc-val">10</span>%)</label><input id="combo-disc" type="range" min="0" max="35" step="1" value="10" /></div>
                <div class="field"><label for="combo-orders">Upgraded Orders / mo</label><input id="combo-orders" type="number" min="1" max="2000" value="85" /></div>
              </div>
              <div class="field" style="margin-top:10px">
                <label for="combo-aov">Current Café Baseline AOV (₹)</label>
                <input id="combo-aov" type="number" min="50" step="5" value="{defaults["baselineAov"]}" />
              </div>
              <div id="combo-result-container" class="combo-result-box"></div>
              <form id="save-combo-form" style="display:flex;gap:8px;margin-top:12px">
                <input type="text" id="combo-name" placeholder="Name this combo (e.g. Morning Pair)..." style="flex:1;border:1px solid var(--border-strong);border-radius:8px;padding:7px 10px;font-size:12.5px" />
                <button type="submit" class="btn btn-primary">Save</button>
              </form>
              <div id="saved-combos-container">{fragments["savedCombosHtml"]}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card table-section">
        <div class="card-header">
          <div>
            <h2 class="card-title">Menu Ledger</h2>
            <p class="card-subtitle">Click any price or unit count to adjust numbers inline.</p>
          </div>
        </div>
        <div class="table-scroll">
          <table class="menu-table">
            <thead>
              <tr>
                <th data-sort="name">Item ↕</th>
                <th data-sort="quadrant">Quadrant</th>
                <th data-sort="sellingPrice">Price (₹)</th>
                <th data-sort="recipeCost">Recipe Cost</th>
                <th data-sort="contributionMargin">Unit CM</th>
                <th data-sort="marginPct">Margin %</th>
                <th data-sort="unitsSold">Units / mo</th>
                <th data-sort="totalProfit">Total Profit</th>
                <th>Recommended Action</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="menu-table-body">{fragments["tableRowsHtml"]}</tbody>
          </table>
        </div>
      </div>
    </div>

    <div id="add-modal" class="modal-backdrop hidden">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Add Menu Item">
        <div class="card-header">
          <div><h2 class="card-title">Add Menu Item</h2><p class="card-subtitle">Define selling price, volume, and recipe ingredients.</p></div>
          <button type="button" class="btn-ghost" id="btn-close-add" style="padding:6px">✕</button>
        </div>
        <form class="card-body" id="add-item-form">
          <div id="add-error" class="error-banner hidden"></div>
          <div class="form-grid">
            <div class="field"><label for="new-name">Item Name</label><input id="new-name" type="text" required placeholder="e.g. Vietnamese Iced Coffee" /></div>
            <div class="field"><label for="new-cat">Category</label><select id="new-cat"><option value="Beverage">Beverage</option><option value="Food">Food</option></select></div>
            <div class="field"><label for="new-price">Selling Price (₹)</label><input id="new-price" type="number" min="10" step="5" value="220" required /></div>
            <div class="field"><label for="new-units">Monthly Units Sold</label><input id="new-units" type="number" min="0" value="180" required /></div>
          </div>
          <div class="field" style="margin-top:10px"><label for="new-desc">Short Description (optional)</label><input id="new-desc" type="text" placeholder="e.g. Espresso over condensed milk" /></div>
          <div style="margin-top:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <span style="font-size:12px;font-weight:600;color:var(--ink-muted)">Recipe Ingredients</span>
              <button type="button" class="btn" id="btn-add-ing-row">+ Add Ingredient</button>
            </div>
            <div id="recipe-rows" style="display:flex;flex-direction:column;gap:8px">
              <div class="recipe-row-grid">
                <select class="rec-ing">{ing_options}</select>
                <input type="number" class="num-input rec-qty" min="0.1" step="any" value="18" />
                <button type="button" class="btn-ghost btn-rm-rec" style="padding:6px">✕</button>
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px">
            <button type="button" class="btn" id="btn-cancel-add">Cancel</button>
            <button type="submit" class="btn btn-primary">Add to Menu</button>
          </div>
        </form>
      </div>
    </div>

    <div id="import-modal" class="modal-backdrop hidden">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Import POS Sales CSV">
        <div class="card-header">
          <div><h2 class="card-title">Import POS Sales CSV</h2><p class="card-subtitle">Updates existing items by name or adds new SKUs (name,category,selling_price,units_sold).</p></div>
          <button type="button" class="btn-ghost" id="btn-close-import" style="padding:6px">✕</button>
        </div>
        <form class="card-body" id="import-csv-form">
          <div id="import-error" class="error-banner hidden"></div>
          <div style="margin-bottom:10px">
            <label for="csv-file" class="btn" style="display:inline-flex;cursor:pointer">Choose .csv file</label>
            <input id="csv-file" type="file" accept=".csv,text/csv" style="display:none" />
          </div>
          <textarea id="csv-text" rows="7" class="mono" style="width:100%;border:1px solid var(--border-strong);border-radius:8px;padding:10px;font-size:12px;background:#fcfaf7">name,category,selling_price,units_sold
Iced Latte,Beverage,245,540
Classic Butter Croissant,Food,165,410
Cortado,Beverage,185,260</textarea>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">
            <button type="button" class="btn" id="btn-cancel-import">Cancel</button>
            <button type="submit" class="btn btn-primary">Import Rows</button>
          </div>
        </form>
      </div>
    </div>

    <template id="ing-options-tpl">{ing_options}</template>
    <script>window.__INIT_STATE__ = {{ baselineOrders: {defaults["baselineOrders"]} }};</script>
    <script src="/static/app.js"></script>
  </body>
</html>
"""
