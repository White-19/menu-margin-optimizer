import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMenuMatrix, simulateCombo } from '../server/matrix.js';
import { createApp } from '../server/index.js';

test('Kasavana & Smith matrix classifies all 4 quadrants accurately', () => {
  const items = [
    { id: 1, name: 'Star Drink', category: 'Beverage', selling_price: 250, units_sold: 400 },
    { id: 2, name: 'Plowhorse Pastry', category: 'Food', selling_price: 140, units_sold: 450 },
    { id: 3, name: 'Puzzle Special', category: 'Beverage', selling_price: 300, units_sold: 80 },
    { id: 4, name: 'Dog Muffin', category: 'Food', selling_price: 120, units_sold: 70 }
  ];
  const recipeRows = [
    { menu_item_id: 1, ingredient_id: 1, ingredient_name: 'Beans', ingredient_category: 'Coffee', unit: 'g', quantity: 20, unit_price: 2.0, default_unit_price: 2.0 },
    { menu_item_id: 2, ingredient_id: 2, ingredient_name: 'Flour', ingredient_category: 'Bakery', unit: 'pc', quantity: 1, unit_price: 70, default_unit_price: 70 },
    { menu_item_id: 3, ingredient_id: 1, ingredient_name: 'Beans', ingredient_category: 'Coffee', unit: 'g', quantity: 20, unit_price: 2.0, default_unit_price: 2.0 },
    { menu_item_id: 4, ingredient_id: 2, ingredient_name: 'Flour', ingredient_category: 'Bakery', unit: 'pc', quantity: 1, unit_price: 70, default_unit_price: 70 }
  ];

  const result = computeMenuMatrix(items, recipeRows, { popularityFactor: 0.7 });
  const byName = Object.fromEntries(result.items.map((i) => [i.name, i]));

  assert.equal(byName['Star Drink'].quadrant, 'Star');
  assert.equal(byName['Plowhorse Pastry'].quadrant, 'Plowhorse');
  assert.equal(byName['Puzzle Special'].quadrant, 'Puzzle');
  assert.equal(byName['Dog Muffin'].quadrant, 'Dog');
});

test('Combo bundle simulator computes AOV lift and break-even discount', () => {
  const beverage = {
    id: 1,
    name: 'Americano',
    sellingPrice: 200,
    recipeCost: 40,
    contributionMargin: 160,
    marginPct: 80
  };
  const food = {
    id: 2,
    name: 'Croissant',
    sellingPrice: 160,
    recipeCost: 80,
    contributionMargin: 80,
    marginPct: 50
  };

  const sim = simulateCombo({
    beverage,
    food,
    discountPct: 10,
    monthlyComboOrders: 100,
    baselineAov: 250,
    baselineMonthlyOrders: 1000
  });

  assert.equal(sim.combinedStandalonePrice, 360);
  assert.equal(sim.bundlePrice, 324);
  assert.equal(sim.bundleCost, 120);
  assert.equal(sim.bundleCm, 204);
  assert.ok(sim.aovLiftRs > 0);
  assert.ok(sim.monthlyIncrementalProfit > 0);
  assert.equal(sim.verdict, 'Strong lift');
});

test('API endpoints persist ingredient price changes and recompute margins', async () => {
  const { app, db } = createApp(':memory:');
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api`;

  try {
    const initialRes = await fetch(`${baseUrl}/matrix`);
    assert.equal(initialRes.status, 200);
    const initial = await initialRes.json();
    assert.equal(initial.items.length, 12);
    assert.ok(initial.summary.quadrantCounts.Star >= 1);
    assert.ok(initial.summary.quadrantCounts.Plowhorse >= 1);
    assert.ok(initial.summary.quadrantCounts.Puzzle >= 1);
    assert.ok(initial.summary.quadrantCounts.Dog >= 1);

    // Double the price of Whole Milk and verify Iced Latte CM drops
    const milk = initial.ingredients.find((i) => i.name === 'Whole Milk');
    const latteBefore = initial.items.find((i) => i.name === 'Iced Latte');

    const patchRes = await fetch(`${baseUrl}/ingredients/${milk.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitPrice: milk.unit_price * 2 })
    });
    assert.equal(patchRes.status, 200);

    const updatedRes = await fetch(`${baseUrl}/matrix`);
    const updated = await updatedRes.json();
    const latteAfter = updated.items.find((i) => i.name === 'Iced Latte');
    assert.ok(latteAfter.recipeCost > latteBefore.recipeCost);
    assert.ok(latteAfter.contributionMargin < latteBefore.contributionMargin);

    // Reset ingredients back to baseline
    const resetRes = await fetch(`${baseUrl}/ingredients/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);

    // Add and delete a menu item
    const createRes = await fetch(`${baseUrl}/menu-items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Espresso Tonic',
        category: 'Beverage',
        sellingPrice: 240,
        unitsSold: 190,
        recipe: [{ ingredientId: milk.id, quantity: 100 }]
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();

    const delRes = await fetch(`${baseUrl}/menu-items/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    // Update cafe settings
    const settingsRes = await fetch(`${baseUrl}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cafeName: 'Roast & Crumb',
        outletName: 'Bandra West',
        periodLabel: 'Dec 2026 POS'
      })
    });
    assert.equal(settingsRes.status, 200);
    const settingsJson = await settingsRes.json();
    assert.equal(settingsJson.settings.cafeName, 'Roast & Crumb');

    // Import CSV rows (1 update, 1 insert)
    const importRes = await fetch(`${baseUrl}/menu-items/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rows: [
          { name: 'Iced Latte', category: 'Beverage', sellingPrice: 250, unitsSold: 525 },
          { name: 'Cortado', category: 'Beverage', sellingPrice: 185, unitsSold: 230 }
        ]
      })
    });
    assert.equal(importRes.status, 200);
    const importJson = await importRes.json();
    assert.equal(importJson.updated, 1);
    assert.equal(importJson.inserted, 1);
  } finally {
    server.close();
    db.close();
  }
});
