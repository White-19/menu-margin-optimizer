import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import { api } from '../api.js';

export default function ComboSimulator({
  items,
  defaults,
  savedCombos,
  onSaveCombo,
  onDeleteCombo
}) {
  const beverages = items.filter((i) => i.category === 'Beverage');
  const foods = items.filter((i) => i.category === 'Food');

  const defaultBev = beverages.find((b) => b.name === 'Americano') || beverages[0];
  const defaultFood =
    foods.find((f) => f.name === 'Classic Butter Croissant') || foods[0];

  const [beverageId, setBeverageId] = useState(defaultBev?.id || '');
  const [foodId, setFoodId] = useState(defaultFood?.id || '');
  const [discountPct, setDiscountPct] = useState(10);
  const [monthlyOrders, setMonthlyOrders] = useState(85);
  const [baselineAov, setBaselineAov] = useState(defaults?.baselineAov || 265);
  const [comboName, setComboName] = useState('');
  const [simulation, setSimulation] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!beverageId && defaultBev) setBeverageId(defaultBev.id);
    if (!foodId && defaultFood) setFoodId(defaultFood.id);
  }, [defaultBev, defaultFood, beverageId, foodId]);

  useEffect(() => {
    if (!beverageId || !foodId) return;
    let cancelled = false;
    api
      .simulateCombo({
        beverageId,
        foodId,
        discountPct,
        monthlyComboOrders: monthlyOrders,
        baselineAov,
        baselineOrders: defaults?.baselineOrders || 2400
      })
      .then((res) => {
        if (!cancelled) setSimulation(res.simulation);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [beverageId, foodId, discountPct, monthlyOrders, baselineAov, items, defaults]);

  async function handleSave(e) {
    e.preventDefault();
    if (!beverageId || !foodId) return;
    const bev = beverages.find((b) => b.id === Number(beverageId));
    const fd = foods.find((f) => f.id === Number(foodId));
    const finalName = comboName.trim() || `${bev?.name || 'Drink'} + ${fd?.name || 'Food'}`;
    setSaving(true);
    try {
      await onSaveCombo({
        name: finalName,
        beverageId: Number(beverageId),
        foodId: Number(foodId),
        discountPct,
        monthlyComboOrders: monthlyOrders
      });
      setComboName('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--ink-muted)' }}>
        Bundle a high-margin drink with a food item to test discounts and check ticket lift.
      </p>

      <div className="form-grid">
        <div className="field">
          <label htmlFor="combo-bev">Beverage</label>
          <select
            id="combo-bev"
            value={beverageId}
            onChange={(e) => setBeverageId(Number(e.target.value))}
          >
            {beverages.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (₹{b.sellingPrice} · {b.marginPct.toFixed(0)}% margin)
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="combo-food">Food Item</label>
          <select
            id="combo-food"
            value={foodId}
            onChange={(e) => setFoodId(Number(e.target.value))}
          >
            {foods.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} (₹{f.sellingPrice} · {f.marginPct.toFixed(0)}% margin)
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="combo-disc">Bundle Discount ({discountPct}%)</label>
          <input
            id="combo-disc"
            type="range"
            min={0}
            max={35}
            step={1}
            value={discountPct}
            onChange={(e) => setDiscountPct(Number(e.target.value))}
          />
        </div>

        <div className="field">
          <label htmlFor="combo-orders">Upgraded Orders / mo</label>
          <input
            id="combo-orders"
            type="number"
            min={1}
            max={2000}
            value={monthlyOrders}
            onChange={(e) => setMonthlyOrders(Math.max(1, Number(e.target.value) || 0))}
          />
        </div>
      </div>

      <div className="field" style={{ marginTop: 10 }}>
        <label htmlFor="combo-aov">Current Café Baseline AOV (₹)</label>
        <input
          id="combo-aov"
          type="number"
          min={50}
          step={5}
          value={baselineAov}
          onChange={(e) => setBaselineAov(Math.max(50, Number(e.target.value) || 200))}
        />
      </div>

      {simulation && (
        <div className="combo-result-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                Standalone ₹{simulation.combinedStandalonePrice} → Bundle Price
              </div>
              <div style={{ fontSize: 21, fontWeight: 700 }} className="mono">
                ₹{simulation.bundlePrice.toFixed(0)}{' '}
                <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--ink-muted)' }}>
                  (save ₹{simulation.discountAmount.toFixed(0)})
                </span>
              </div>
            </div>
            <span
              className={`q-badge ${
                simulation.verdict === 'Strong lift' || simulation.verdict === 'Accretive'
                  ? 'q-Star'
                  : simulation.verdict === 'Margin-dilutive'
                  ? 'q-Plowhorse'
                  : 'q-Dog'
              }`}
            >
              {simulation.verdict}
            </span>
          </div>

          <div className="combo-metrics">
            <div className="combo-stat">
              <div className="combo-stat-label">Projected AOV Lift</div>
              <div className="combo-stat-value mono">
                ₹{simulation.baselineAov.toFixed(0)} → ₹{simulation.projectedAov.toFixed(1)}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--star)' }} className="mono">
                +₹{simulation.aovLiftRs.toFixed(1)} (+{simulation.aovLiftPct.toFixed(1)}%)
              </div>
            </div>

            <div className="combo-stat">
              <div className="combo-stat-label">Bundle Margin</div>
              <div className="combo-stat-value mono">
                ₹{simulation.bundleCm.toFixed(0)} ({simulation.bundleMarginPct.toFixed(1)}%)
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }} className="mono">
                Cost ₹{simulation.bundleCost.toFixed(0)} · Break-even ≤ {simulation.breakEvenDiscountPct.toFixed(1)}%
              </div>
            </div>

            <div className="combo-stat">
              <div className="combo-stat-label">Monthly Profit Delta</div>
              <div
                className="combo-stat-value mono"
                style={{
                  color:
                    simulation.monthlyIncrementalProfit >= 0 ? 'var(--star)' : 'var(--dog)'
                }}
              >
                {simulation.monthlyIncrementalProfit >= 0 ? '+' : ''}₹
                {Math.round(simulation.monthlyIncrementalProfit).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>vs solo drink orders</div>
            </div>

            <div className="combo-stat">
              <div className="combo-stat-label">Monthly Revenue Lift</div>
              <div className="combo-stat-value mono">
                +₹{Math.round(simulation.monthlyIncrementalRevenue).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {simulation.monthlyComboOrders} combos/mo
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSave}
            style={{ display: 'flex', gap: 8, marginTop: 12 }}
          >
            <input
              type="text"
              placeholder="Name this combo (e.g. Morning Pair)..."
              value={comboName}
              onChange={(e) => setComboName(e.target.value)}
              style={{
                flex: 1,
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
                padding: '7px 10px',
                fontSize: 12.5
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <BookmarkPlus size={14} />
              Save
            </button>
          </form>
        </div>
      )}

      {savedCombos.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 4 }}>
            Saved Combos ({savedCombos.length})
          </div>
          {savedCombos.map((c) => (
            <div key={c.id} className="saved-combo-item">
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  {c.beverage.name} + {c.food.name} · {c.discountPct}% off →{' '}
                  <span className="mono">
                    ₹{c.bundlePrice.toFixed(0)} ({c.bundleMarginPct.toFixed(0)}% CM)
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: 6, borderRadius: 6, cursor: 'pointer' }}
                title="Delete saved combo"
                onClick={() => onDeleteCombo(c.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
