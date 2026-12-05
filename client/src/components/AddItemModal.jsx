import React, { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';

export default function AddItemModal({ ingredients, onClose, onCreate }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Beverage');
  const [sellingPrice, setSellingPrice] = useState(220);
  const [unitsSold, setUnitsSold] = useState(180);
  const [description, setDescription] = useState('');
  const [recipeRows, setRecipeRows] = useState([
    { ingredientId: ingredients[0]?.id || 1, quantity: 18 },
    { ingredientId: ingredients[6]?.id || 7, quantity: 1 }
  ]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const estimatedCost = recipeRows.reduce((sum, row) => {
    const ing = ingredients.find((i) => i.id === Number(row.ingredientId));
    return sum + (ing ? ing.unit_price * (Number(row.quantity) || 0) : 0);
  }, 0);

  function addRecipeRow() {
    if (!ingredients.length) return;
    setRecipeRows((prev) => [...prev, { ingredientId: ingredients[0].id, quantity: 1 }]);
  }

  function updateRow(idx, patch) {
    setRecipeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function removeRow(idx) {
    setRecipeRows((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Please enter a menu item name.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim(),
        category,
        sellingPrice: Number(sellingPrice),
        unitsSold: Math.round(Number(unitsSold)),
        description,
        recipe: recipeRows.map((r) => ({
          ingredientId: Number(r.ingredientId),
          quantity: Number(r.quantity)
        }))
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Add Menu Item</h2>
            <p className="card-subtitle">Define selling price, volume, and recipe ingredients.</p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose} style={{ padding: 6 }}>
            <X size={16} />
          </button>
        </div>

        <form className="card-body" onSubmit={handleSubmit}>
          {error && (
            <div
              style={{
                background: 'var(--dog-bg)',
                color: 'var(--dog)',
                padding: '8px 10px',
                borderRadius: 8,
                fontSize: 12.5,
                marginBottom: 12
              }}
            >
              {error}
            </div>
          )}

          <div className="form-grid">
            <div className="field">
              <label htmlFor="new-name">Item Name</label>
              <input
                id="new-name"
                type="text"
                placeholder="e.g. Vietnamese Iced Coffee"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="new-cat">Category</label>
              <select
                id="new-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Beverage">Beverage</option>
                <option value="Food">Food</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="new-price">Selling Price (₹)</label>
              <input
                id="new-price"
                type="number"
                min={10}
                step={5}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="new-units">Monthly Units Sold</label>
              <input
                id="new-units"
                type="number"
                min={0}
                value={unitsSold}
                onChange={(e) => setUnitsSold(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: 10 }}>
            <label htmlFor="new-desc">Short Description (optional)</label>
            <input
              id="new-desc"
              type="text"
              placeholder="e.g. Espresso over condensed milk and ice"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)' }}>
                Recipe Ingredients (Est. Cost ₹{estimatedCost.toFixed(1)})
              </span>
              <button type="button" className="btn" onClick={addRecipeRow}>
                <Plus size={13} />
                Add Ingredient
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recipeRows.map((row, idx) => {
                const ing = ingredients.find((i) => i.id === Number(row.ingredientId));
                return (
                  <div
                    key={idx}
                    style={{ display: 'grid', gridTemplateColumns: '1fr 90px 34px', gap: 8, alignItems: 'center' }}
                  >
                    <select
                      value={row.ingredientId}
                      onChange={(e) => updateRow(idx, { ingredientId: Number(e.target.value) })}
                      style={{
                        border: '1px solid var(--border-strong)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        fontSize: 12.5
                      }}
                    >
                      {ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} (₹{i.unit_price}/{i.unit})
                        </option>
                      ))}
                    </select>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input
                        type="number"
                        className="num-input"
                        min={0.1}
                        step="any"
                        value={row.quantity}
                        onChange={(e) => updateRow(idx, { quantity: e.target.value })}
                      />
                      <span style={{ fontSize: 11, color: 'var(--ink-subtle)' }}>{ing?.unit || ''}</span>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => removeRow(idx)}
                      style={{ padding: 6 }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Add to Menu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
