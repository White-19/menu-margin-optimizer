import React, { useState } from 'react';
import { ArrowUpDown, Trash2 } from 'lucide-react';

export default function MenuTable({
  items,
  selectedItemId,
  onSelectItem,
  onUpdateItem,
  onDeleteItem
}) {
  const [sortKey, setSortKey] = useState('totalProfit');
  const [sortDir, setSortDir] = useState('desc');

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const sorted = [...items].sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (typeof av === 'string') {
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    }
    return sortDir === 'asc' ? av - bv : bv - av;
  });

  return (
    <div className="card table-section">
      <div className="card-header">
        <div>
          <h2 className="card-title">Menu Ledger</h2>
          <p className="card-subtitle">
            Click any price or unit count to adjust numbers inline.
          </p>
        </div>
      </div>

      <div className="table-scroll">
        <table className="menu-table">
          <thead>
            <tr>
              <th onClick={() => toggleSort('name')}>
                Item <ArrowUpDown size={11} style={{ verticalAlign: 'middle' }} />
              </th>
              <th onClick={() => toggleSort('quadrant')}>Quadrant</th>
              <th onClick={() => toggleSort('sellingPrice')}>Price (₹)</th>
              <th onClick={() => toggleSort('recipeCost')}>Recipe Cost</th>
              <th onClick={() => toggleSort('contributionMargin')}>Unit CM</th>
              <th onClick={() => toggleSort('marginPct')}>Margin %</th>
              <th onClick={() => toggleSort('unitsSold')}>Units / mo</th>
              <th onClick={() => toggleSort('totalProfit')}>Total Profit</th>
              <th>Recommended Action</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((item) => (
              <tr
                key={item.id}
                className={item.id === selectedItemId ? 'selected-row' : ''}
                onClick={() => onSelectItem(item.id)}
              >
                <td>
                  <div style={{ fontWeight: 600 }}>{item.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-subtle)' }}>{item.category}</div>
                </td>
                <td>
                  <span className={`q-badge q-${item.quadrant}`}>{item.quadrant}</span>
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="number"
                    className="inline-edit-input"
                    min={1}
                    step={5}
                    defaultValue={item.sellingPrice}
                    key={`price-${item.id}-${item.sellingPrice}`}
                    aria-label={`${item.name} selling price`}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0 && val !== item.sellingPrice) {
                        onUpdateItem(item.id, { sellingPrice: val });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </td>
                <td className="mono">
                  ₹{item.recipeCost.toFixed(1)}
                  {Math.abs(item.costDelta) >= 0.1 && (
                    <div
                      style={{
                        fontSize: 10.5,
                        color: item.costDelta > 0 ? 'var(--dog)' : 'var(--star)'
                      }}
                    >
                      {item.costDelta > 0 ? '+' : ''}₹{item.costDelta.toFixed(1)}
                    </div>
                  )}
                </td>
                <td className="mono" style={{ fontWeight: 600 }}>
                  ₹{item.contributionMargin.toFixed(1)}
                </td>
                <td className="mono">{item.marginPct.toFixed(1)}%</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="number"
                    className="inline-edit-input"
                    min={0}
                    step={5}
                    defaultValue={item.unitsSold}
                    key={`units-${item.id}-${item.unitsSold}`}
                    aria-label={`${item.name} units sold`}
                    onBlur={(e) => {
                      const val = Math.round(Number(e.target.value));
                      if (Number.isInteger(val) && val >= 0 && val !== item.unitsSold) {
                        onUpdateItem(item.id, { unitsSold: val });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </td>
                <td className="mono">
                  ₹{Math.round(item.totalProfit).toLocaleString('en-IN')}
                </td>
                <td style={{ maxWidth: 260, fontSize: 12, color: 'var(--ink-muted)' }}>
                  <strong style={{ color: 'var(--ink)' }}>{item.action}:</strong>{' '}
                  {item.recommendation}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: 5, borderRadius: 6, cursor: 'pointer' }}
                    title={`Delete ${item.name}`}
                    onClick={() => onDeleteItem(item.id, item.name)}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
