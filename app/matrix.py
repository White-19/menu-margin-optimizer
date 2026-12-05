"""Kasavana & Smith Menu Engineering Matrix and Combo Bundle Simulator."""

from __future__ import annotations

import math
from typing import Any

QUADRANT_META: dict[str, dict[str, str]] = {
    "Star": {
        "label": "Star",
        "summary": "High popularity, high margin",
        "action": "Feature prominently",
        "guidance": "Protect recipe consistency and place at visual focal points on the menu board.",
    },
    "Plowhorse": {
        "label": "Plowhorse",
        "summary": "High popularity, low margin",
        "action": "Re-price or pair",
        "guidance": "Test a modest price lift, trim ingredient cost, or bundle with a high-margin drink.",
    },
    "Puzzle": {
        "label": "Puzzle",
        "summary": "Low popularity, high margin",
        "action": "Promote & upsell",
        "guidance": "Spotlight with staff recommendations, tasting notes, or limited-time menu callouts.",
    },
    "Dog": {
        "label": "Dog",
        "summary": "Low popularity, low margin",
        "action": "Rework or cut",
        "guidance": "Simplify prep cost, raise price significantly, or retire to reduce SKU clutter.",
    },
}


def round2(value: float) -> float:
    return round(float(value) + 1e-12, 2)


def compute_menu_matrix(
    raw_items: list[dict[str, Any]],
    recipe_rows: list[dict[str, Any]],
    popularity_factor: float = 0.7,
) -> dict[str, Any]:
    """Compute the Kasavana & Smith Menu Engineering Matrix from raw menu and recipe rows."""
    recipe_map: dict[int, list[dict[str, Any]]] = {}
    for row in recipe_rows:
        item_id = int(row["menu_item_id"])
        recipe_map.setdefault(item_id, []).append(
            {
                "ingredientId": int(row["ingredient_id"]),
                "name": row["ingredient_name"],
                "category": row["ingredient_category"],
                "unit": row["unit"],
                "quantity": float(row["quantity"]),
                "unitPrice": float(row["unit_price"]),
                "defaultUnitPrice": float(row["default_unit_price"]),
                "lineCost": round2(float(row["quantity"]) * float(row["unit_price"])),
            }
        )

    enriched: list[dict[str, Any]] = []
    for item in raw_items:
        item_id = int(item["id"])
        ingredients = recipe_map.get(item_id, [])
        recipe_cost = round2(sum(ing["quantity"] * ing["unitPrice"] for ing in ingredients))
        base_recipe_cost = round2(sum(ing["quantity"] * ing["defaultUnitPrice"] for ing in ingredients))
        selling_price = float(item["selling_price"])
        units_sold = int(item["units_sold"])
        contribution_margin = round2(selling_price - recipe_cost)
        base_cm = round2(selling_price - base_recipe_cost)
        margin_pct = round2((contribution_margin / selling_price) * 100) if selling_price > 0 else 0.0
        food_cost_pct = round2((recipe_cost / selling_price) * 100) if selling_price > 0 else 0.0
        total_revenue = round2(selling_price * units_sold)
        total_profit = round2(contribution_margin * units_sold)

        enriched.append(
            {
                "id": item_id,
                "name": item["name"],
                "category": item["category"],
                "description": item.get("description") or "",
                "sellingPrice": selling_price,
                "unitsSold": units_sold,
                "recipeCost": recipe_cost,
                "baseRecipeCost": base_recipe_cost,
                "costDelta": round2(recipe_cost - base_recipe_cost),
                "contributionMargin": contribution_margin,
                "baseContributionMargin": base_cm,
                "marginDelta": round2(contribution_margin - base_cm),
                "marginPct": margin_pct,
                "foodCostPct": food_cost_pct,
                "totalRevenue": total_revenue,
                "totalProfit": total_profit,
                "ingredients": ingredients,
            }
        )

    item_count = len(enriched)
    total_units = sum(i["unitsSold"] for i in enriched)
    total_revenue = round2(sum(i["totalRevenue"] for i in enriched))
    total_profit = round2(sum(i["totalProfit"] for i in enriched))
    total_cost = round2(sum(i["recipeCost"] * i["unitsSold"] for i in enriched))

    weighted_avg_cm = round2(total_profit / total_units) if total_units > 0 else 0.0
    pop_thresh_pct = round2((100.0 / item_count) * popularity_factor) if item_count > 0 else 0.0
    pop_thresh_units = round2((total_units / item_count) * popularity_factor) if item_count > 0 else 0.0
    avg_item_price = round2(total_revenue / total_units) if total_units > 0 else 0.0

    items: list[dict[str, Any]] = []
    for item in enriched:
        mix_pct = round2((item["unitsSold"] / total_units) * 100) if total_units > 0 else 0.0
        is_high_pop = item["unitsSold"] >= pop_thresh_units
        is_high_cm = item["contributionMargin"] >= weighted_avg_cm

        if is_high_pop and is_high_cm:
            quadrant = "Star"
        elif is_high_pop and not is_high_cm:
            quadrant = "Plowhorse"
        elif not is_high_pop and is_high_cm:
            quadrant = "Puzzle"
        else:
            quadrant = "Dog"

        meta = QUADRANT_META[quadrant]
        cm_gap = round2(weighted_avg_cm - item["contributionMargin"])
        specific_tip = meta["guidance"]
        if quadrant == "Plowhorse" and cm_gap > 0:
            specific_tip = (
                f"Needs +₹{math.ceil(cm_gap)} in price or cost savings to cross the "
                f"₹{weighted_avg_cm:.0f} margin benchmark."
            )
        elif quadrant == "Puzzle" and pop_thresh_units > item["unitsSold"]:
            unit_gap = math.ceil(pop_thresh_units - item["unitsSold"])
            specific_tip = (
                f"Already beats the margin benchmark by ₹{abs(cm_gap):.0f}/unit — needs "
                f"+{unit_gap} monthly orders to become a Star."
            )

        items.append(
            {
                **item,
                "mixPct": mix_pct,
                "quadrant": quadrant,
                "action": meta["action"],
                "recommendation": specific_tip,
            }
        )

    quadrant_counts = {
        q: sum(1 for i in items if i["quadrant"] == q)
        for q in ("Star", "Plowhorse", "Puzzle", "Dog")
    }

    return {
        "summary": {
            "itemCount": item_count,
            "totalUnits": total_units,
            "totalRevenue": total_revenue,
            "totalProfit": total_profit,
            "totalCost": total_cost,
            "overallMarginPct": round2((total_profit / total_revenue) * 100) if total_revenue > 0 else 0.0,
            "weightedAvgCm": weighted_avg_cm,
            "popularityThresholdUnits": pop_thresh_units,
            "popularityThresholdPct": pop_thresh_pct,
            "popularityFactor": popularity_factor,
            "avgItemPrice": avg_item_price,
            "quadrantCounts": quadrant_counts,
        },
        "items": items,
    }


def simulate_combo(
    beverage: dict[str, Any],
    food: dict[str, Any],
    discount_pct: float = 10.0,
    monthly_combo_orders: int = 80,
    baseline_aov: float = 265.0,
    baseline_monthly_orders: int = 2400,
) -> dict[str, Any]:
    """Simulate pairing a high-margin beverage with a food item to measure AOV & margin lift."""
    safe_discount = min(max(float(discount_pct or 0), 0.0), 50.0)
    orders = max(int(monthly_combo_orders or 0), 0)
    aov_base = max(float(baseline_aov or 0), 1.0)
    total_orders = max(int(baseline_monthly_orders or 1), orders, 1)

    combined_standalone_price = round2(beverage["sellingPrice"] + food["sellingPrice"])
    discount_amount = round2((combined_standalone_price * safe_discount) / 100.0)
    bundle_price = round2(combined_standalone_price - discount_amount)
    bundle_cost = round2(beverage["recipeCost"] + food["recipeCost"])
    bundle_cm = round2(bundle_price - bundle_cost)
    bundle_margin_pct = round2((bundle_cm / bundle_price) * 100.0) if bundle_price > 0 else 0.0

    standalone_combined_cm = round2(beverage["contributionMargin"] + food["contributionMargin"])
    standalone_margin_pct = (
        round2((standalone_combined_cm / combined_standalone_price) * 100.0)
        if combined_standalone_price > 0
        else 0.0
    )

    solo_order_value = float(beverage["sellingPrice"])
    solo_order_cm = float(beverage["contributionMargin"])

    inc_aov_per_order = round2(bundle_price - solo_order_value)
    inc_profit_per_order = round2(bundle_cm - solo_order_cm)

    baseline_revenue = total_orders * aov_base
    projected_revenue = baseline_revenue + orders * inc_aov_per_order
    projected_aov = round2(projected_revenue / total_orders)
    aov_lift_rs = round2(projected_aov - aov_base)
    aov_lift_pct = round2((aov_lift_rs / aov_base) * 100.0)

    monthly_inc_revenue = round2(orders * inc_aov_per_order)
    monthly_inc_profit = round2(orders * inc_profit_per_order)

    max_profitable_bundle_price = bundle_cost + solo_order_cm
    break_even_discount_pct = (
        round2(max(0.0, ((combined_standalone_price - max_profitable_bundle_price) / combined_standalone_price) * 100.0))
        if combined_standalone_price > 0
        else 0.0
    )

    verdict = "Accretive"
    if bundle_cm <= 0:
        verdict = "Loss-making"
    elif inc_profit_per_order <= 0:
        verdict = "Margin-dilutive"
    elif bundle_margin_pct >= 62:
        verdict = "Strong lift"

    return {
        "beverage": {
            "id": beverage["id"],
            "name": beverage["name"],
            "sellingPrice": beverage["sellingPrice"],
            "recipeCost": beverage["recipeCost"],
            "contributionMargin": beverage["contributionMargin"],
            "marginPct": beverage["marginPct"],
        },
        "food": {
            "id": food["id"],
            "name": food["name"],
            "sellingPrice": food["sellingPrice"],
            "recipeCost": food["recipeCost"],
            "contributionMargin": food["contributionMargin"],
            "marginPct": food["marginPct"],
        },
        "discountPct": safe_discount,
        "discountAmount": discount_amount,
        "combinedStandalonePrice": combined_standalone_price,
        "bundlePrice": bundle_price,
        "bundleCost": bundle_cost,
        "bundleCm": bundle_cm,
        "bundleMarginPct": bundle_margin_pct,
        "standaloneMarginPct": standalone_margin_pct,
        "incrementalAovPerConvertedOrder": inc_aov_per_order,
        "incrementalProfitPerConvertedOrder": inc_profit_per_order,
        "baselineAov": round2(aov_base),
        "projectedAov": projected_aov,
        "aovLiftRs": aov_lift_rs,
        "aovLiftPct": aov_lift_pct,
        "monthlyComboOrders": orders,
        "monthlyIncrementalRevenue": monthly_inc_revenue,
        "monthlyIncrementalProfit": monthly_inc_profit,
        "breakEvenDiscountPct": break_even_discount_pct,
        "verdict": verdict,
    }
