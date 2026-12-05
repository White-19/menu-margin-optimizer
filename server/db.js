import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'menu_matrix.db');

/**
 * Open (or create) the SQLite database, initialize tables, and seed initial cafe data if empty.
 * Passing ':memory:' creates an isolated in-memory DB for tests.
 */
export function initDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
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
  `);

  const settingsRow = db.prepare('SELECT COUNT(*) AS count FROM cafe_settings').get();
  if (settingsRow.count === 0) {
    db.prepare(
      'INSERT INTO cafe_settings (id, cafe_name, outlet_name, period_label) VALUES (1, ?, ?, ?)'
    ).run('Copper Kettle Roasters', 'Indiranagar, BLR', 'Nov 2026 POS');
  }

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM menu_items').get();
  if (countRow.count === 0) {
    seedDatabase(db);
  }

  return db;
}

export function seedDatabase(db) {
  const ingredients = [
    { name: 'Specialty Espresso Beans', category: 'Coffee', unit: 'g', price: 1.6, pack: '₹1,600 / kg' },
    { name: 'Whole Milk', category: 'Dairy', unit: 'ml', price: 0.075, pack: '₹75 / L' },
    { name: 'Oat Milk', category: 'Alt Milk', unit: 'ml', price: 0.26, pack: '₹260 / L' },
    { name: 'Ceremonial Matcha', category: 'Tea', unit: 'g', price: 12.0, pack: '₹1,200 / 100g' },
    { name: 'House Chocolate Syrup', category: 'Syrup', unit: 'ml', price: 0.55, pack: '₹550 / L' },
    { name: 'Vanilla & Caramel Syrup', category: 'Syrup', unit: 'ml', price: 0.45, pack: '₹450 / L' },
    { name: 'Cup, Lid & Sleeve', category: 'Packaging', unit: 'pc', price: 9.0, pack: '₹9 / cup set' },
    { name: 'Butter Croissant Base', category: 'Bakery', unit: 'pc', price: 62.0, pack: '₹62 / pc' },
    { name: 'Artisan Sourdough & Spread', category: 'Kitchen', unit: 'serving', price: 58.0, pack: '₹58 / serving' },
    { name: 'Avocado & Herb Mix', category: 'Produce', unit: 'serving', price: 54.0, pack: '₹54 / serving' },
    { name: 'Pesto & Paneer Filling', category: 'Kitchen', unit: 'serving', price: 48.0, pack: '₹48 / serving' },
    { name: 'Food Box & Napkin', category: 'Packaging', unit: 'pc', price: 11.0, pack: '₹11 / box' }
  ];

  const insertIng = db.prepare(`
    INSERT INTO ingredients (name, category, unit, unit_price, default_unit_price, pack_label)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const ingIdByName = {};
  for (const ing of ingredients) {
    const res = insertIng.run(ing.name, ing.category, ing.unit, ing.price, ing.price, ing.pack);
    ingIdByName[ing.name] = Number(res.lastInsertRowid);
  }

  const menuItems = [
    {
      name: 'Iced Latte',
      category: 'Beverage',
      price: 240,
      units: 510,
      desc: 'Double espresso over cold whole milk and ice',
      recipe: [
        ['Specialty Espresso Beans', 18],
        ['Whole Milk', 220],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Cappuccino',
      category: 'Beverage',
      price: 210,
      units: 460,
      desc: 'Classic textured whole milk and double shot',
      recipe: [
        ['Specialty Espresso Beans', 18],
        ['Whole Milk', 160],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Americano',
      category: 'Beverage',
      price: 190,
      units: 420,
      desc: 'Double espresso diluted with hot filtered water',
      recipe: [
        ['Specialty Espresso Beans', 18],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Cold Brew Tonic',
      category: 'Beverage',
      price: 250,
      units: 145,
      desc: 'Slow-steeped single origin concentrate with botanical tonic',
      recipe: [
        ['Specialty Espresso Beans', 22],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Oat Matcha Latte',
      category: 'Beverage',
      price: 290,
      units: 130,
      desc: 'Whisked Uji matcha over steamed oat milk',
      recipe: [
        ['Ceremonial Matcha', 4],
        ['Oat Milk', 220],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Hot Chocolate',
      category: 'Beverage',
      price: 185,
      units: 360,
      desc: 'Dark cocoa ganache steamed with whole milk',
      recipe: [
        ['House Chocolate Syrup', 35],
        ['Whole Milk', 220],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Filter Kaapi',
      category: 'Beverage',
      price: 140,
      units: 490,
      desc: 'Traditional chicory-roast decoction with frothy milk',
      recipe: [
        ['Specialty Espresso Beans', 20],
        ['Whole Milk', 150],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Caramel Oat Frappe',
      category: 'Beverage',
      price: 230,
      units: 110,
      desc: 'Blended iced espresso with oat milk and caramel syrup',
      recipe: [
        ['Specialty Espresso Beans', 18],
        ['Oat Milk', 200],
        ['Vanilla & Caramel Syrup', 25],
        ['Cup, Lid & Sleeve', 1]
      ]
    },
    {
      name: 'Classic Butter Croissant',
      category: 'Food',
      price: 160,
      units: 390,
      desc: 'Flaky laminated butter croissant baked fresh every morning',
      recipe: [
        ['Butter Croissant Base', 1],
        ['Food Box & Napkin', 1]
      ]
    },
    {
      name: 'Pesto Paneer Panini',
      category: 'Food',
      price: 240,
      units: 340,
      desc: 'Pressed sourdough panini with basil pesto and grilled paneer',
      recipe: [
        ['Artisan Sourdough & Spread', 1],
        ['Pesto & Paneer Filling', 1],
        ['Food Box & Napkin', 1]
      ]
    },
    {
      name: 'Avocado Sourdough Toast',
      category: 'Food',
      price: 320,
      units: 120,
      desc: 'Open-faced sourdough topped with smashed avocado and dukkah',
      recipe: [
        ['Artisan Sourdough & Spread', 1],
        ['Avocado & Herb Mix', 1],
        ['Food Box & Napkin', 1]
      ]
    },
    {
      name: 'Chocolate Croissant Box',
      category: 'Food',
      price: 175,
      units: 95,
      desc: 'Warm butter pastry filled with dark chocolate drizzle',
      recipe: [
        ['Butter Croissant Base', 1],
        ['House Chocolate Syrup', 30],
        ['Food Box & Napkin', 1]
      ]
    }
  ];

  const insertItem = db.prepare(`
    INSERT INTO menu_items (name, category, selling_price, units_sold, description)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertRecipe = db.prepare(`
    INSERT INTO recipe_ingredients (menu_item_id, ingredient_id, quantity)
    VALUES (?, ?, ?)
  `);

  const itemIdByName = {};
  for (const item of menuItems) {
    const res = insertItem.run(item.name, item.category, item.price, item.units, item.desc);
    const itemId = Number(res.lastInsertRowid);
    itemIdByName[item.name] = itemId;
    for (const [ingName, qty] of item.recipe) {
      insertRecipe.run(itemId, ingIdByName[ingName], qty);
    }
  }

  db.prepare(`
    INSERT INTO saved_combos (name, beverage_id, food_id, discount_pct, monthly_combo_orders, conversion_lift_pct)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'Morning Commuter Pair',
    itemIdByName['Americano'],
    itemIdByName['Classic Butter Croissant'],
    10,
    90,
    22
  );

  db.prepare(`
    INSERT INTO saved_combos (name, beverage_id, food_id, discount_pct, monthly_combo_orders, conversion_lift_pct)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'Lunch Power Combo',
    itemIdByName['Iced Latte'],
    itemIdByName['Pesto Paneer Panini'],
    12,
    75,
    18
  );
}
