"""REST API router for Café Menu & Margin Matrix Optimizer."""

from __future__ import annotations

import math
import sqlite3
from typing import Any
from urllib.parse import parse_qs

from app.matrix import compute_menu_matrix, simulate_combo
from app.views import render_dashboard_fragments


def _load_matrix_data(conn: sqlite3.Connection, popularity_factor: float = 0.7) -> dict[str, Any]:
    raw_items = [
        dict(r)
        for r in conn.execute(
            "SELECT id, name, category, selling_price, units_sold, description FROM menu_items ORDER BY id ASC"
        ).fetchall()
    ]
    recipe_rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT
              ri.menu_item_id,
              ri.ingredient_id,
              ri.quantity,
              i.name AS ingredient_name,
              i.category AS ingredient_category,
              i.unit,
              i.unit_price,
              i.default_unit_price
            FROM recipe_ingredients ri
            JOIN ingredients i ON i.id = ri.ingredient_id
            ORDER BY ri.id ASC
            """
        ).fetchall()
    ]
    return compute_menu_matrix(raw_items, recipe_rows, popularity_factor=popularity_factor)


def _is_finite_number(val: Any) -> bool:
    try:
        num = float(val)
        return math.isfinite(num)
    except (TypeError, ValueError):
        return False


def dispatch_api_request(
    conn: sqlite3.Connection,
    method: str,
    path: str,
    query_string: str = "",
    body: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    """Route /api/* requests and return (http_status, json_payload)."""
    payload = body or {}
    query = parse_qs(query_string)

    if method == "GET" and path == "/api/health":
        return 200, {"ok": True}

    if method == "GET" and path == "/api/matrix":
        try:
            raw_factor = float(query.get("popularityFactor", ["0.7"])[0])
            factor = raw_factor if 0 < raw_factor <= 1.5 and math.isfinite(raw_factor) else 0.7
        except (TypeError, ValueError):
            factor = 0.7

        matrix = _load_matrix_data(conn, factor)
        settings_row = conn.execute(
            "SELECT cafe_name, outlet_name, period_label FROM cafe_settings WHERE id = 1"
        ).fetchone()
        ingredients = [
            dict(r)
            for r in conn.execute(
                "SELECT id, name, category, unit, unit_price, default_unit_price, pack_label FROM ingredients ORDER BY id ASC"
            ).fetchall()
        ]
        saved_combos = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, name, beverage_id, food_id, discount_pct, monthly_combo_orders, conversion_lift_pct, created_at
                FROM saved_combos ORDER BY id DESC
                """
            ).fetchall()
        ]

        item_by_id = {i["id"]: i for i in matrix["items"]}
        baseline_aov = round(matrix["summary"]["avgItemPrice"] * 1.28) or 265
        baseline_orders = max(round(matrix["summary"]["totalUnits"] * 0.75), 100)

        hydrated_combos = []
        for combo in saved_combos:
            bev = item_by_id.get(combo["beverage_id"])
            food = item_by_id.get(combo["food_id"])
            if not bev or not food:
                continue
            sim = simulate_combo(
                beverage=bev,
                food=food,
                discount_pct=combo["discount_pct"],
                monthly_combo_orders=combo["monthly_combo_orders"],
                baseline_aov=baseline_aov,
                baseline_monthly_orders=baseline_orders,
            )
            hydrated_combos.append(
                {
                    "id": combo["id"],
                    "name": combo["name"],
                    "createdAt": combo["created_at"],
                    **sim,
                }
            )

        settings = (
            {
                "cafeName": settings_row["cafe_name"],
                "outletName": settings_row["outlet_name"],
                "periodLabel": settings_row["period_label"],
            }
            if settings_row
            else {
                "cafeName": "Copper Kettle Roasters",
                "outletName": "Indiranagar, BLR",
                "periodLabel": "Nov 2026 POS",
            }
        )

        return 200, {
            **matrix,
            "settings": settings,
            "ingredients": ingredients,
            "combos": hydrated_combos,
            "defaults": {"baselineAov": baseline_aov, "baselineOrders": baseline_orders},
        }

    if method == "GET" and path == "/api/fragments":
        _, matrix_data = dispatch_api_request(conn, "GET", "/api/matrix", query_string)
        raw_factor = matrix_data["summary"]["popularityFactor"]
        quadrant_filter = query.get("quadrantFilter", ["All"])[0]
        raw_sel = query.get("selectedItemId", [""])[0]
        selected_id = int(raw_sel) if raw_sel.isdigit() else None
        show_labels = query.get("showLabels", ["1"])[0] != "0"
        sort_key = query.get("sortKey", ["totalProfit"])[0]
        sort_dir = query.get("sortDir", ["desc"])[0]
        fragments = render_dashboard_fragments(
            matrix_data,
            popularity_factor=raw_factor,
            quadrant_filter=quadrant_filter,
            selected_item_id=selected_id,
            show_labels=show_labels,
            sort_key=sort_key,
            sort_dir=sort_dir,
        )
        return 200, fragments

    if method == "PATCH" and path == "/api/settings":
        existing = conn.execute(
            "SELECT cafe_name, outlet_name, period_label FROM cafe_settings WHERE id = 1"
        ).fetchone()
        cafe_name = (
            payload.get("cafeName", "").strip()
            if isinstance(payload.get("cafeName"), str) and payload.get("cafeName", "").strip()
            else (existing["cafe_name"] if existing else "Copper Kettle Roasters")
        )
        outlet_name = (
            payload.get("outletName", "").strip()
            if isinstance(payload.get("outletName"), str) and payload.get("outletName", "").strip()
            else (existing["outlet_name"] if existing else "Indiranagar, BLR")
        )
        period_label = (
            payload.get("periodLabel", "").strip()
            if isinstance(payload.get("periodLabel"), str) and payload.get("periodLabel", "").strip()
            else (existing["period_label"] if existing else "Nov 2026 POS")
        )
        conn.execute(
            "UPDATE cafe_settings SET cafe_name = ?, outlet_name = ?, period_label = ? WHERE id = 1",
            (cafe_name, outlet_name, period_label),
        )
        conn.commit()
        return 200, {"settings": {"cafeName": cafe_name, "outletName": outlet_name, "periodLabel": period_label}}

    if method == "POST" and path == "/api/ingredients/reset":
        conn.execute("UPDATE ingredients SET unit_price = default_unit_price")
        conn.commit()
        ingredients = [dict(r) for r in conn.execute("SELECT * FROM ingredients ORDER BY id ASC").fetchall()]
        return 200, {"ingredients": ingredients}

    if method == "PATCH" and path.startswith("/api/ingredients/"):
        raw_id = path.removeprefix("/api/ingredients/")
        if not raw_id.isdigit() or not _is_finite_number(payload.get("unitPrice")):
            return 400, {"error": "Valid ingredient id and non-negative unitPrice required."}
        ing_id = int(raw_id)
        unit_price = float(payload["unitPrice"])
        if unit_price < 0:
            return 400, {"error": "Valid ingredient id and non-negative unitPrice required."}

        cur = conn.execute("UPDATE ingredients SET unit_price = ? WHERE id = ?", (unit_price, ing_id))
        conn.commit()
        if cur.rowcount == 0:
            return 404, {"error": "Ingredient not found."}
        updated = dict(conn.execute("SELECT * FROM ingredients WHERE id = ?", (ing_id,)).fetchone())
        return 200, {"ingredient": updated}

    if method == "POST" and path == "/api/menu-items/import":
        rows = payload.get("rows")
        if not isinstance(rows, list) or not rows:
            return 400, {"error": "Provide at least one valid CSV row."}

        updated = 0
        inserted = 0
        for row in rows:
            if not isinstance(row, dict):
                continue
            name = row.get("name", "").strip() if isinstance(row.get("name"), str) else ""
            category = "Food" if row.get("category") == "Food" else "Beverage"
            if not name or not _is_finite_number(row.get("sellingPrice")) or not _is_finite_number(row.get("unitsSold")):
                continue
            price = float(row["sellingPrice"])
            units = round(float(row["unitsSold"]))
            if price <= 0 or units < 0:
                continue

            existing = conn.execute("SELECT id FROM menu_items WHERE LOWER(name) = LOWER(?)", (name,)).fetchone()
            if existing:
                conn.execute(
                    "UPDATE menu_items SET category = ?, selling_price = ?, units_sold = ? WHERE id = ?",
                    (category, price, units, existing["id"]),
                )
                updated += 1
            else:
                conn.execute(
                    "INSERT INTO menu_items (name, category, selling_price, units_sold, description) VALUES (?, ?, ?, ?, ?)",
                    (name, category, price, units, "Imported from POS CSV"),
                )
                inserted += 1

        if updated == 0 and inserted == 0:
            return 400, {"error": "No valid rows found in CSV."}
        conn.commit()
        return 200, {"updated": updated, "inserted": inserted}

    if method == "POST" and path == "/api/menu-items":
        name = payload.get("name", "").strip() if isinstance(payload.get("name"), str) else ""
        category = payload.get("category")
        if not name:
            return 400, {"error": "Item name is required."}
        if category not in ("Beverage", "Food"):
            return 400, {"error": "Category must be Beverage or Food."}
        if not _is_finite_number(payload.get("sellingPrice")) or not _is_finite_number(payload.get("unitsSold")):
            return 400, {"error": "Valid sellingPrice (> 0) and integer unitsSold (>= 0) required."}
        price = float(payload["sellingPrice"])
        units_raw = float(payload["unitsSold"])
        if price <= 0 or units_raw < 0 or not units_raw.is_integer():
            return 400, {"error": "Valid sellingPrice (> 0) and integer unitsSold (>= 0) required."}
        units = int(units_raw)
        desc = str(payload.get("description") or "").strip()

        try:
            cur = conn.execute(
                "INSERT INTO menu_items (name, category, selling_price, units_sold, description) VALUES (?, ?, ?, ?, ?)",
                (name, category, price, units, desc),
            )
            menu_item_id = int(cur.lastrowid)
            recipe = payload.get("recipe")
            if isinstance(recipe, list):
                for row in recipe:
                    if not isinstance(row, dict):
                        continue
                    if _is_finite_number(row.get("ingredientId")) and _is_finite_number(row.get("quantity")):
                        ing_id = int(row["ingredientId"])
                        qty = float(row["quantity"])
                        if qty > 0:
                            conn.execute(
                                "INSERT INTO recipe_ingredients (menu_item_id, ingredient_id, quantity) VALUES (?, ?, ?)",
                                (menu_item_id, ing_id, qty),
                            )
            conn.commit()
            return 201, {"id": menu_item_id}
        except sqlite3.IntegrityError:
            conn.rollback()
            return 409, {"error": "A menu item with that name already exists."}

    if path.startswith("/api/menu-items/"):
        raw_id = path.removeprefix("/api/menu-items/")
        if not raw_id.isdigit():
            return 400, {"error": "Invalid menu item id."}
        item_id = int(raw_id)

        if method == "PATCH":
            existing = conn.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
            if not existing:
                return 404, {"error": "Menu item not found."}

            next_price = (
                float(payload["sellingPrice"])
                if "sellingPrice" in payload and _is_finite_number(payload["sellingPrice"])
                else float(existing["selling_price"])
            )
            next_units_raw = (
                float(payload["unitsSold"])
                if "unitsSold" in payload and _is_finite_number(payload["unitsSold"])
                else float(existing["units_sold"])
            )
            next_name = (
                payload["name"].strip()
                if isinstance(payload.get("name"), str) and payload["name"].strip()
                else existing["name"]
            )
            if next_price <= 0 or next_units_raw < 0 or not next_units_raw.is_integer():
                return 400, {"error": "sellingPrice must be > 0 and unitsSold must be an integer >= 0."}

            conn.execute(
                "UPDATE menu_items SET name = ?, selling_price = ?, units_sold = ? WHERE id = ?",
                (next_name, next_price, int(next_units_raw), item_id),
            )
            if isinstance(payload.get("recipe"), list):
                conn.execute("DELETE FROM recipe_ingredients WHERE menu_item_id = ?", (item_id,))
                for row in payload["recipe"]:
                    if _is_finite_number(row.get("ingredientId")) and _is_finite_number(row.get("quantity")):
                        qty = float(row["quantity"])
                        if qty > 0:
                            conn.execute(
                                "INSERT INTO recipe_ingredients (menu_item_id, ingredient_id, quantity) VALUES (?, ?, ?)",
                                (item_id, int(row["ingredientId"]), qty),
                            )
            conn.commit()
            return 200, {"ok": True}

        if method == "DELETE":
            cur = conn.execute("DELETE FROM menu_items WHERE id = ?", (item_id,))
            conn.commit()
            if cur.rowcount == 0:
                return 404, {"error": "Menu item not found."}
            return 200, {"ok": True}

    if method == "POST" and path == "/api/combos/simulate":
        if not _is_finite_number(payload.get("beverageId")) or not _is_finite_number(payload.get("foodId")):
            return 400, {"error": "Valid beverageId and foodId are required."}
        bev_id = int(payload["beverageId"])
        food_id = int(payload["foodId"])
        matrix = _load_matrix_data(conn)
        bev = next((i for i in matrix["items"] if i["id"] == bev_id), None)
        food = next((i for i in matrix["items"] if i["id"] == food_id), None)
        if not bev or not food:
            return 404, {"error": "Selected beverage or food item not found."}

        sim = simulate_combo(
            beverage=bev,
            food=food,
            discount_pct=float(payload.get("discountPct", 10)),
            monthly_combo_orders=int(payload.get("monthlyComboOrders", 80)),
            baseline_aov=float(payload.get("baselineAov") or round(matrix["summary"]["avgItemPrice"] * 1.28)),
            baseline_monthly_orders=int(payload.get("baselineOrders") or round(matrix["summary"]["totalUnits"] * 0.75)),
        )
        return 200, {"simulation": sim}

    if method == "POST" and path == "/api/combos":
        name = payload.get("name", "").strip() if isinstance(payload.get("name"), str) else ""
        if not name:
            return 400, {"error": "Combo name is required."}
        if not _is_finite_number(payload.get("beverageId")) or not _is_finite_number(payload.get("foodId")):
            return 400, {"error": "Valid beverageId and foodId are required."}
        disc = float(payload["discountPct"]) if _is_finite_number(payload.get("discountPct")) else 10.0
        orders = int(payload["monthlyComboOrders"]) if _is_finite_number(payload.get("monthlyComboOrders")) else 80
        cur = conn.execute(
            "INSERT INTO saved_combos (name, beverage_id, food_id, discount_pct, monthly_combo_orders) VALUES (?, ?, ?, ?, ?)",
            (name, int(payload["beverageId"]), int(payload["foodId"]), disc, orders),
        )
        conn.commit()
        return 201, {"id": int(cur.lastrowid)}

    if method == "DELETE" and path.startswith("/api/combos/"):
        raw_id = path.removeprefix("/api/combos/")
        if not raw_id.isdigit():
            return 400, {"error": "Invalid combo id."}
        cur = conn.execute("DELETE FROM saved_combos WHERE id = ?", (int(raw_id),))
        conn.commit()
        if cur.rowcount == 0:
            return 404, {"error": "Combo not found."}
        return 200, {"ok": True}

    return 404, {"error": "Endpoint not found."}
