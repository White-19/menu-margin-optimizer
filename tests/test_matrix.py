"""Unit and API tests for the Python + SQLite Café Menu Margin Matrix backend."""

from __future__ import annotations

import unittest

from app.db import init_database
from app.matrix import compute_menu_matrix, simulate_combo
from app.router import dispatch_api_request
from app.views import render_full_page


class MatrixTests(unittest.TestCase):
    def test_quadrant_classification(self):
        items = [
            {"id": 1, "name": "Star Drink", "category": "Beverage", "selling_price": 250, "units_sold": 400},
            {"id": 2, "name": "Plowhorse Pastry", "category": "Food", "selling_price": 140, "units_sold": 450},
            {"id": 3, "name": "Puzzle Special", "category": "Beverage", "selling_price": 300, "units_sold": 80},
            {"id": 4, "name": "Dog Muffin", "category": "Food", "selling_price": 120, "units_sold": 70},
        ]
        recipe_rows = [
            {"menu_item_id": 1, "ingredient_id": 1, "ingredient_name": "Beans", "ingredient_category": "Coffee", "unit": "g", "quantity": 20, "unit_price": 2.0, "default_unit_price": 2.0},
            {"menu_item_id": 2, "ingredient_id": 2, "ingredient_name": "Flour", "ingredient_category": "Bakery", "unit": "pc", "quantity": 1, "unit_price": 70, "default_unit_price": 70},
            {"menu_item_id": 3, "ingredient_id": 1, "ingredient_name": "Beans", "ingredient_category": "Coffee", "unit": "g", "quantity": 20, "unit_price": 2.0, "default_unit_price": 2.0},
            {"menu_item_id": 4, "ingredient_id": 2, "ingredient_name": "Flour", "ingredient_category": "Bakery", "unit": "pc", "quantity": 1, "unit_price": 70, "default_unit_price": 70},
        ]

        result = compute_menu_matrix(items, recipe_rows, popularity_factor=0.7)
        by_name = {i["name"]: i for i in result["items"]}

        self.assertEqual(by_name["Star Drink"]["quadrant"], "Star")
        self.assertEqual(by_name["Plowhorse Pastry"]["quadrant"], "Plowhorse")
        self.assertEqual(by_name["Puzzle Special"]["quadrant"], "Puzzle")
        self.assertEqual(by_name["Dog Muffin"]["quadrant"], "Dog")

    def test_combo_simulator_aov_lift(self):
        beverage = {
            "id": 1,
            "name": "Americano",
            "sellingPrice": 200,
            "recipeCost": 40,
            "contributionMargin": 160,
            "marginPct": 80,
        }
        food = {
            "id": 2,
            "name": "Croissant",
            "sellingPrice": 160,
            "recipeCost": 80,
            "contributionMargin": 80,
            "marginPct": 50,
        }

        sim = simulate_combo(
            beverage=beverage,
            food=food,
            discount_pct=10,
            monthly_combo_orders=100,
            baseline_aov=250,
            baseline_monthly_orders=1000,
        )
        self.assertEqual(sim["combinedStandalonePrice"], 360)
        self.assertEqual(sim["bundlePrice"], 324)
        self.assertEqual(sim["bundleCost"], 120)
        self.assertEqual(sim["bundleCm"], 204)
        self.assertGreater(sim["aovLiftRs"], 0)
        self.assertGreater(sim["monthlyIncrementalProfit"], 0)
        self.assertEqual(sim["verdict"], "Strong lift")

    def test_api_routes_and_sqlite_persistence(self):
        conn = init_database(":memory:")
        try:
            status, initial = dispatch_api_request(conn, "GET", "/api/matrix")
            self.assertEqual(status, 200)
            self.assertEqual(len(initial["items"]), 12)
            self.assertEqual(initial["settings"]["cafeName"], "Copper Kettle Roasters")

            milk = next(i for i in initial["ingredients"] if i["name"] == "Whole Milk")
            latte_before = next(i for i in initial["items"] if i["name"] == "Iced Latte")

            status, _ = dispatch_api_request(
                conn, "PATCH", f"/api/ingredients/{milk['id']}", body={"unitPrice": milk["unit_price"] * 2}
            )
            self.assertEqual(status, 200)

            _, updated = dispatch_api_request(conn, "GET", "/api/matrix")
            latte_after = next(i for i in updated["items"] if i["name"] == "Iced Latte")
            self.assertGreater(latte_after["recipeCost"], latte_before["recipeCost"])
            self.assertLess(latte_after["contributionMargin"], latte_before["contributionMargin"])

            status, _ = dispatch_api_request(conn, "POST", "/api/ingredients/reset")
            self.assertEqual(status, 200)

            status, settings_res = dispatch_api_request(
                conn,
                "PATCH",
                "/api/settings",
                body={"cafeName": "Roast & Crumb", "outletName": "Bandra West", "periodLabel": "Dec 2026 POS"},
            )
            self.assertEqual(status, 200)
            self.assertEqual(settings_res["settings"]["cafeName"], "Roast & Crumb")

            status, import_res = dispatch_api_request(
                conn,
                "POST",
                "/api/menu-items/import",
                body={
                    "rows": [
                        {"name": "Iced Latte", "category": "Beverage", "sellingPrice": 250, "unitsSold": 525},
                        {"name": "Cortado", "category": "Beverage", "sellingPrice": 185, "unitsSold": 230},
                    ]
                },
            )
            self.assertEqual(status, 200)
            self.assertEqual(import_res["updated"], 1)
            self.assertEqual(import_res["inserted"], 1)

            status, fragments = dispatch_api_request(conn, "GET", "/api/fragments", "quadrantFilter=Star")
            self.assertEqual(status, 200)
            self.assertIn("<svg", fragments["svgHtml"])
            self.assertIn("Iced Latte", fragments["tableRowsHtml"])

            _, latest = dispatch_api_request(conn, "GET", "/api/matrix")
            page_html = render_full_page(latest)
            self.assertIn("Roast &amp; Crumb", page_html)
            self.assertIn("Menu Map", page_html)
        finally:
            conn.close()


if __name__ == "__main__":
    unittest.main()
