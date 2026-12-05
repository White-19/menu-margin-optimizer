import React from 'react';
import { RotateCcw } from 'lucide-react';

export default function RecipeCostPanel({
  ingredients,
  items,
  onChangeIngredient,
  onResetIngredients
}) {
  const modifiedCount = ingredients.filter(
    (ing) => Math.abs(ing.unit_price - ing.default_unit_price) > 0.0001
  ).length;

  const usageCountMap = new Map();
  for (const item of items) {
    for (const ing of item.ingredients) {
      usageCountMap.set(ing.ingredientId, (usageCountMap.get(ing.ingredientId) || 0) + 1);
    }
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 12
        }}
      >
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>
          Drag a slider or type a vendor rate to see how milk, bean, or packaging hikes hit margins.
        </p>
        <button
          type="button"
          className="btn"
          onClick={onResetIngredients}
          disabled={modifiedCount === 0}
          style={{ opacity: modifiedCount === 0 ? 0.5 : 1, flexShrink: 0 }}
        >
          <RotateCcw size={13} />
          Reset{modifiedCount > 0 ? ` (${modifiedCount})` : ''}
        </button>
      </div>

      <div className="ingredient-list">
        {ingredients.map((ing) => {
          const base = Number(ing.default_unit_price);
          const current = Number(ing.unit_price);
          const pctDelta = base > 0 ? ((current - base) / base) * 100 : 0;
          const isModified = Math.abs(pctDelta) >= 0.1;
          const step = base < 0.2 ? 0.005 : base < 1 ? 0.01 : base < 15 ? 0.25 : 1;
          const minPrice = Math.max(step, Math.round((base * 0.5) / step) * step);
          const maxPrice = Math.max(minPrice + step * 10, Math.round((base * 2.0) / step) * step);
          const affected = usageCountMap.get(ing.id) || 0;

          return (
            <div key={ing.id} className={`ingredient-row ${isModified ? 'modified' : ''}`}>
              <div className="ingredient-top">
                <div>
                  <div className="ingredient-name">{ing.name}</div>
                  <div className="ingredient-meta">
                    {ing.category} · Base {ing.pack_label} · Used in {affected}{' '}
                    {affected === 1 ? 'item' : 'items'}
                  </div>
                </div>
                {isModified && (
                  <span className={`delta-tag ${pctDelta > 0 ? 'delta-up' : 'delta-down'} mono`}>
                    {pctDelta > 0 ? '+' : ''}
                    {pctDelta.toFixed(0)}%
                  </span>
                )}
              </div>

              <div className="ingredient-controls">
                <input
                  type="range"
                  min={minPrice}
                  max={maxPrice}
                  step={step}
                  value={current}
                  aria-label={`${ing.name} unit price slider`}
                  onChange={(e) => onChangeIngredient(ing.id, Number(e.target.value))}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>₹</span>
                  <input
                    type="number"
                    className="num-input"
                    min={0}
                    step={step}
                    value={current}
                    aria-label={`${ing.name} unit price`}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 0) {
                        onChangeIngredient(ing.id, val);
                      }
                    }}
                  />
                  <span style={{ fontSize: 11, color: 'var(--ink-subtle)' }}>/{ing.unit}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
