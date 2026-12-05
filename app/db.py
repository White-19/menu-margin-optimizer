"""SQLite persistence and seed data for Café Menu & Margin Matrix Optimizer."""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "menu_matrix.db"


def init_database(db_path: str | Path | None = None) -> sqlite3.Connection:
    """Open (or create) SQLite database, initialize schema, and seed initial café data."""
    target = str(db_path or os.environ.get("DB_PATH") or DEFAULT_DB_PATH)
    if target != ":memory:":
        Path(target).parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(target, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")

    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS ingredients (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL,
          unit TEXT NOT NULL,
          unit_price REAL NOT NULL,
          default_unit_price REAL NOT NULL,
          pack_label TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS menu_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL CHECK (category IN ('Beverage', 'Food')),
          selling_price REAL NOT NULL,
          units_sold INTEGER NOT NULL DEFAULT 0,
          description TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS recipe_ingredients (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          menu_item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
          ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
          quantity REAL NOT NULL,
          UNIQUE (menu_item_id, ingredient_id)
        );

        CREATE TABLE IF NOT EXISTS saved_combos (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          beverage_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
          food_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
          discount_pct REAL NOT NULL,
          monthly_combo_orders INTEGER NOT NULL DEFAULT 60,
          conversion_lift_pct REAL NOT NULL DEFAULT 18,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS cafe_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          cafe_name TEXT NOT NULL,
          outlet_name TEXT NOT NULL,
          period_label TEXT NOT NULL
        );
        """
    )

    settings_count = conn.execute("SELECT COUNT(*) AS count FROM cafe_settings").fetchone()["count"]
    if settings_count == 0:
        conn.execute(
            "INSERT INTO cafe_settings (id, cafe_name, outlet_name, period_label) VALUES (1, ?, ?, ?)",
            ("Copper Kettle Roasters", "Indiranagar, BLR", "Nov 2026 POS"),
        )

    item_count = conn.execute("SELECT COUNT(*) AS count FROM menu_items").fetchone()["count"]
    if item_count == 0:
        seed_database(conn)

    conn.commit()
    return conn


def seed_database(conn: sqlite3.Connection) -> None:
    """Populate realistic specialty café ingredients, menu items, recipes, and sample combos."""
    ingredients = [
        ("Specialty Espresso Beans", "Coffee", "g", 1.6, "₹1,600 / kg"),
        ("Whole Milk", "Dairy", "ml", 0.075, "₹75 / L"),
        ("Oat Milk", "Alt Milk", "ml", 0.26, "₹260 / L"),
        ("Ceremonial Matcha", "Tea", "g", 12.0, "₹1,200 / 100g"),
        ("House Chocolate Syrup", "Syrup", "ml", 0.55, "₹550 / L"),
        ("Vanilla & Caramel Syrup", "Syrup", "ml", 0.45, "₹450 / L"),
        ("Cup, Lid & Sleeve", "Packaging", "pc", 9.0, "₹9 / cup set"),
        ("Butter Croissant Base", "Bakery", "pc", 62.0, "₹62 / pc"),
        ("Artisan Sourdough & Spread", "Kitchen", "serving", 58.0, "₹58 / serving"),
        ("Avocado & Herb Mix", "Produce", "serving", 54.0, "₹54 / serving"),
        ("Pesto & Paneer Filling", "Kitchen", "serving", 48.0, "₹48 / serving"),
        ("Food Box & Napkin", "Packaging", "pc", 11.0, "₹11 / box"),
    ]

    ing_id_by_name: dict[str, int] = {}
    for name, category, unit, price, pack in ingredients:
        cur = conn.execute(
            """
            INSERT INTO ingredients (name, category, unit, unit_price, default_unit_price, pack_label)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (name, category, unit, price, price, pack),
        )
        ing_id_by_name[name] = int(cur.lastrowid)

    menu_items = [
        ("Iced Latte", "Beverage", 240, 510, "Double espresso over cold whole milk and ice", [
            ("Specialty Espresso Beans", 18), ("Whole Milk", 220), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Cappuccino", "Beverage", 210, 460, "Classic textured whole milk and double shot", [
            ("Specialty Espresso Beans", 18), ("Whole Milk", 160), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Americano", "Beverage", 190, 420, "Double espresso diluted with hot filtered water", [
            ("Specialty Espresso Beans", 18), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Cold Brew Tonic", "Beverage", 250, 145, "Slow-steeped single origin concentrate with botanical tonic", [
            ("Specialty Espresso Beans", 22), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Oat Matcha Latte", "Beverage", 290, 130, "Whisked Uji matcha over steamed oat milk", [
            ("Ceremonial Matcha", 4), ("Oat Milk", 220), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Hot Chocolate", "Beverage", 185, 360, "Dark cocoa ganache steamed with whole milk", [
            ("House Chocolate Syrup", 35), ("Whole Milk", 220), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Filter Kaapi", "Beverage", 140, 490, "Traditional chicory-roast decoction with frothy milk", [
            ("Specialty Espresso Beans", 20), ("Whole Milk", 150), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Caramel Oat Frappe", "Beverage", 230, 110, "Blended iced espresso with oat milk and caramel syrup", [
            ("Specialty Espresso Beans", 18), ("Oat Milk", 200), ("Vanilla & Caramel Syrup", 25), ("Cup, Lid & Sleeve", 1),
        ]),
        ("Classic Butter Croissant", "Food", 160, 390, "Flaky laminated butter croissant baked fresh every morning", [
            ("Butter Croissant Base", 1), ("Food Box & Napkin", 1),
        ]),
        ("Pesto Paneer Panini", "Food", 240, 340, "Pressed sourdough panini with basil pesto and grilled paneer", [
            ("Artisan Sourdough & Spread", 1), ("Pesto & Paneer Filling", 1), ("Food Box & Napkin", 1),
        ]),
        ("Avocado Sourdough Toast", "Food", 320, 120, "Open-faced sourdough topped with smashed avocado and dukkah", [
            ("Artisan Sourdough & Spread", 1), ("Avocado & Herb Mix", 1), ("Food Box & Napkin", 1),
        ]),
        ("Chocolate Croissant Box", "Food", 175, 95, "Warm butter pastry filled with dark chocolate drizzle", [
            ("Butter Croissant Base", 1), ("House Chocolate Syrup", 30), ("Food Box & Napkin", 1),
        ]),
    ]

    item_id_by_name: dict[str, int] = {}
    for name, category, price, units, desc, recipe in menu_items:
        cur = conn.execute(
            "INSERT INTO menu_items (name, category, selling_price, units_sold, description) VALUES (?, ?, ?, ?, ?)",
            (name, category, price, units, desc),
        )
        item_id = int(cur.lastrowid)
        item_id_by_name[name] = item_id
        for ing_name, qty in recipe:
            conn.execute(
                "INSERT INTO recipe_ingredients (menu_item_id, ingredient_id, quantity) VALUES (?, ?, ?)",
                (item_id, ing_id_by_name[ing_name], qty),
            )

    conn.execute(
        """
        INSERT INTO saved_combos (name, beverage_id, food_id, discount_pct, monthly_combo_orders, conversion_lift_pct)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        ("Morning Commuter Pair", item_id_by_name["Americano"], item_id_by_name["Classic Butter Croissant"], 10, 90, 22),
    )
    conn.execute(
        """
        INSERT INTO saved_combos (name, beverage_id, food_id, discount_pct, monthly_combo_orders, conversion_lift_pct)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        ("Lunch Power Combo", item_id_by_name["Iced Latte"], item_id_by_name["Pesto Paneer Panini"], 12, 75, 18),
    )
    conn.commit()
