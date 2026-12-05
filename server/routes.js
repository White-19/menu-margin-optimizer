import express from 'express';
import { computeMenuMatrix, simulateCombo } from './matrix.js';

function loadMatrixData(db, popularityFactor = 0.7) {
  const rawItems = db
    .prepare('SELECT id, name, category, selling_price, units_sold, description FROM menu_items ORDER BY id ASC')
    .all();

  const recipeRows = db
    .prepare(`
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
    `)
    .all();

  return computeMenuMatrix(rawItems, recipeRows, { popularityFactor });
}

export function createApiRouter(db) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Full dashboard snapshot: matrix + ingredients + saved combos
  router.get('/matrix', (req, res) => {
    const rawFactor = Number(req.query.popularityFactor);
    const popularityFactor = Number.isFinite(rawFactor) && rawFactor > 0 && rawFactor <= 1.5 ? rawFactor : 0.7;

    const matrix = loadMatrixData(db, popularityFactor);
    const settingsRow = db
      .prepare('SELECT cafe_name, outlet_name, period_label FROM cafe_settings WHERE id = 1')
      .get();
    const ingredients = db
      .prepare('SELECT id, name, category, unit, unit_price, default_unit_price, pack_label FROM ingredients ORDER BY id ASC')
      .all();
    const savedCombos = db
      .prepare('SELECT id, name, beverage_id, food_id, discount_pct, monthly_combo_orders, conversion_lift_pct, created_at FROM saved_combos ORDER BY id DESC')
      .all();

    const itemById = new Map(matrix.items.map((item) => [item.id, item]));
    const baselineAov = Math.round(matrix.summary.avgItemPrice * 1.28) || 265;
    const baselineOrders = Math.max(Math.round(matrix.summary.totalUnits * 0.75), 100);

    const hydratedCombos = savedCombos
      .map((c) => {
        const beverage = itemById.get(c.beverage_id);
        const food = itemById.get(c.food_id);
        if (!beverage || !food) return null;
        return {
          id: c.id,
          name: c.name,
          createdAt: c.created_at,
          ...simulateCombo({
            beverage,
            food,
            discountPct: c.discount_pct,
            monthlyComboOrders: c.monthly_combo_orders,
            baselineAov,
            baselineMonthlyOrders: baselineOrders
          })
        };
      })
      .filter(Boolean);

    res.json({
      ...matrix,
      settings: settingsRow
        ? {
            cafeName: settingsRow.cafe_name,
            outletName: settingsRow.outlet_name,
            periodLabel: settingsRow.period_label
          }
        : {
            cafeName: 'Copper Kettle Roasters',
            outletName: 'Indiranagar, BLR',
            periodLabel: 'Nov 2026 POS'
          },
      ingredients,
      combos: hydratedCombos,
      defaults: {
        baselineAov,
        baselineOrders
      }
    });
  });

  // Update cafe profile / outlet / sales period
  router.patch('/settings', (req, res) => {
    const existing = db
      .prepare('SELECT cafe_name, outlet_name, period_label FROM cafe_settings WHERE id = 1')
      .get();
    const cafeName =
      typeof req.body?.cafeName === 'string' && req.body.cafeName.trim()
        ? req.body.cafeName.trim()
        : existing?.cafe_name || 'Copper Kettle Roasters';
    const outletName =
      typeof req.body?.outletName === 'string' && req.body.outletName.trim()
        ? req.body.outletName.trim()
        : existing?.outlet_name || 'Indiranagar, BLR';
    const periodLabel =
      typeof req.body?.periodLabel === 'string' && req.body.periodLabel.trim()
        ? req.body.periodLabel.trim()
        : existing?.period_label || 'Nov 2026 POS';

    db.prepare(
      'UPDATE cafe_settings SET cafe_name = ?, outlet_name = ?, period_label = ? WHERE id = 1'
    ).run(cafeName, outletName, periodLabel);

    res.json({ settings: { cafeName, outletName, periodLabel } });
  });

  // Bulk upsert menu items from POS CSV rows
  router.post('/menu-items/import', (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) {
      return res.status(400).json({ error: 'Provide at least one valid CSV row.' });
    }

    const findByName = db.prepare('SELECT id FROM menu_items WHERE LOWER(name) = LOWER(?)');
    const updateItem = db.prepare(
      'UPDATE menu_items SET category = ?, selling_price = ?, units_sold = ? WHERE id = ?'
    );
    const insertItem = db.prepare(
      'INSERT INTO menu_items (name, category, selling_price, units_sold, description) VALUES (?, ?, ?, ?, ?)'
    );

    let updated = 0;
    let inserted = 0;

    for (const row of rows) {
      const name = typeof row?.name === 'string' ? row.name.trim() : '';
      const category = row?.category === 'Food' ? 'Food' : 'Beverage';
      const price = Number(row?.sellingPrice);
      const units = Math.round(Number(row?.unitsSold));
      if (!name || !Number.isFinite(price) || price <= 0 || !Number.isInteger(units) || units < 0) {
        continue;
      }

      const existing = findByName.get(name);
      if (existing) {
        updateItem.run(category, price, units, existing.id);
        updated += 1;
      } else {
        insertItem.run(name, category, price, units, 'Imported from POS CSV');
        inserted += 1;
      }
    }

    if (updated === 0 && inserted === 0) {
      return res.status(400).json({ error: 'No valid rows found in CSV.' });
    }

    res.json({ updated, inserted });
  });

  // Update a single ingredient supplier price
  router.patch('/ingredients/:id', (req, res) => {
    const id = Number(req.params.id);
    const unitPrice = Number(req.body?.unitPrice);
    if (!Number.isInteger(id) || !Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ error: 'Valid ingredient id and non-negative unitPrice required.' });
    }

    const result = db.prepare('UPDATE ingredients SET unit_price = ? WHERE id = ?').run(unitPrice, id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Ingredient not found.' });
    }

    const updated = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
    res.json({ ingredient: updated });
  });

  // Reset all ingredient prices back to supplier baseline
  router.post('/ingredients/reset', (_req, res) => {
    db.prepare('UPDATE ingredients SET unit_price = default_unit_price').run();
    const ingredients = db.prepare('SELECT * FROM ingredients ORDER BY id ASC').all();
    res.json({ ingredients });
  });

  // Create a new menu item with recipe rows
  router.post('/menu-items', (req, res) => {
    const { name, category, sellingPrice, unitsSold, description = '', recipe = [] } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Item name is required.' });
    }
    if (category !== 'Beverage' && category !== 'Food') {
      return res.status(400).json({ error: 'Category must be Beverage or Food.' });
    }
    const price = Number(sellingPrice);
    const units = Number(unitsSold);
    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(units) || units < 0) {
      return res.status(400).json({ error: 'Valid sellingPrice (> 0) and integer unitsSold (>= 0) required.' });
    }

    try {
      const insertResult = db
        .prepare('INSERT INTO menu_items (name, category, selling_price, units_sold, description) VALUES (?, ?, ?, ?, ?)')
        .run(name.trim(), category, price, units, String(description).trim());
      const menuItemId = Number(insertResult.lastInsertRowid);

      const insertRecipe = db.prepare(
        'INSERT INTO recipe_ingredients (menu_item_id, ingredient_id, quantity) VALUES (?, ?, ?)'
      );
      for (const row of Array.isArray(recipe) ? recipe : []) {
        const ingId = Number(row.ingredientId);
        const qty = Number(row.quantity);
        if (Number.isInteger(ingId) && Number.isFinite(qty) && qty > 0) {
          insertRecipe.run(menuItemId, ingId, qty);
        }
      }

      res.status(201).json({ id: menuItemId });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({ error: 'A menu item with that name already exists.' });
      }
      throw err;
    }
  });

  // Update selling price, units sold, or recipe of an existing menu item
  router.patch('/menu-items/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid menu item id.' });
    }

    const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }

    const nextPrice = req.body?.sellingPrice !== undefined ? Number(req.body.sellingPrice) : existing.selling_price;
    const nextUnits = req.body?.unitsSold !== undefined ? Number(req.body.unitsSold) : existing.units_sold;
    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : existing.name;

    if (!Number.isFinite(nextPrice) || nextPrice <= 0 || !Number.isInteger(nextUnits) || nextUnits < 0) {
      return res.status(400).json({ error: 'sellingPrice must be > 0 and unitsSold must be an integer >= 0.' });
    }

    db.prepare('UPDATE menu_items SET name = ?, selling_price = ?, units_sold = ? WHERE id = ?').run(
      nextName,
      nextPrice,
      nextUnits,
      id
    );

    if (Array.isArray(req.body?.recipe)) {
      db.prepare('DELETE FROM recipe_ingredients WHERE menu_item_id = ?').run(id);
      const insertRecipe = db.prepare(
        'INSERT INTO recipe_ingredients (menu_item_id, ingredient_id, quantity) VALUES (?, ?, ?)'
      );
      for (const row of req.body.recipe) {
        const ingId = Number(row.ingredientId);
        const qty = Number(row.quantity);
        if (Number.isInteger(ingId) && Number.isFinite(qty) && qty > 0) {
          insertRecipe.run(id, ingId, qty);
        }
      }
    }

    res.json({ ok: true });
  });

  // Delete a menu item
  router.delete('/menu-items/:id', (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Menu item not found.' });
    }
    res.json({ ok: true });
  });

  // Simulate a combo bundle without persisting
  router.post('/combos/simulate', (req, res) => {
    const { beverageId, foodId, discountPct, monthlyComboOrders, baselineAov, baselineOrders } = req.body || {};
    const matrix = loadMatrixData(db);
    const beverage = matrix.items.find((i) => i.id === Number(beverageId));
    const food = matrix.items.find((i) => i.id === Number(foodId));

    if (!beverage || !food) {
      return res.status(404).json({ error: 'Selected beverage or food item not found.' });
    }

    const simulation = simulateCombo({
      beverage,
      food,
      discountPct,
      monthlyComboOrders,
      baselineAov: baselineAov ?? Math.round(matrix.summary.avgItemPrice * 1.28),
      baselineMonthlyOrders: baselineOrders ?? Math.round(matrix.summary.totalUnits * 0.75)
    });

    res.json({ simulation });
  });

  // Save a simulated combo bundle
  router.post('/combos', (req, res) => {
    const { name, beverageId, foodId, discountPct = 10, monthlyComboOrders = 80 } = req.body || {};
    const bevId = Number(beverageId);
    const fdId = Number(foodId);
    const disc = Number(discountPct);
    const orders = Number(monthlyComboOrders);

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Combo name is required.' });
    }
    if (!Number.isInteger(bevId) || !Number.isInteger(fdId)) {
      return res.status(400).json({ error: 'Valid beverageId and foodId are required.' });
    }

    const result = db
      .prepare(
        'INSERT INTO saved_combos (name, beverage_id, food_id, discount_pct, monthly_combo_orders) VALUES (?, ?, ?, ?, ?)'
      )
      .run(name.trim(), bevId, fdId, Number.isFinite(disc) ? disc : 10, Number.isInteger(orders) ? orders : 80);

    res.status(201).json({ id: Number(result.lastInsertRowid) });
  });

  // Delete a saved combo
  router.delete('/combos/:id', (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM saved_combos WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Combo not found.' });
    }
    res.json({ ok: true });
  });

  return router;
}
