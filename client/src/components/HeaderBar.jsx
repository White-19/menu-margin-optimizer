import React, { useState } from 'react';
import { Check, Download, Pencil, Plus, Upload } from 'lucide-react';

const formatInr = (n) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n));

export default function HeaderBar({
  settings,
  summary,
  popularityFactor,
  onChangeFactor,
  onSaveSettings,
  onExportCsv,
  onOpenImportCsv,
  onOpenAddItem
}) {
  const [editing, setEditing] = useState(false);
  const [cafeName, setCafeName] = useState(settings?.cafeName || 'Copper Kettle Roasters');
  const [outletName, setOutletName] = useState(settings?.outletName || 'Indiranagar, BLR');
  const [periodLabel, setPeriodLabel] = useState(settings?.periodLabel || 'Nov 2026 POS');

  function startEdit() {
    setCafeName(settings?.cafeName || 'Copper Kettle Roasters');
    setOutletName(settings?.outletName || 'Indiranagar, BLR');
    setPeriodLabel(settings?.periodLabel || 'Nov 2026 POS');
    setEditing(true);
  }

  async function submitEdit(e) {
    e.preventDefault();
    await onSaveSettings({ cafeName, outletName, periodLabel });
    setEditing(false);
  }

  return (
    <>
      <header className="top-header">
        <div>
          {!editing ? (
            <>
              <div className="store-meta-row">
                <button
                  type="button"
                  className="store-tag"
                  onClick={startEdit}
                  title="Edit café name, branch, or sales period"
                >
                  <span>{settings?.outletName || 'Indiranagar, BLR'}</span>
                  <Pencil size={10} />
                </button>
                <span className="store-period mono" onClick={startEdit}>
                  {settings?.periodLabel || 'Nov 2026 POS'} · {summary.itemCount} active SKUs
                </span>
              </div>
              <h1 className="brand-title serif" onClick={startEdit} title="Click to rename café">
                {settings?.cafeName || 'Copper Kettle Roasters'} — Menu Margin Ledger
              </h1>
              <p className="brand-subtitle">
                Kasavana &amp; Smith matrix · Popularity vs. unit margin after recipe &amp; packaging cost.
              </p>
            </>
          ) : (
            <form className="store-edit-form" onSubmit={submitEdit}>
              <input
                type="text"
                className="store-edit-input"
                value={cafeName}
                onChange={(e) => setCafeName(e.target.value)}
                placeholder="Café name"
                aria-label="Café name"
                style={{ width: 210, fontWeight: 600 }}
              />
              <input
                type="text"
                className="store-edit-input"
                value={outletName}
                onChange={(e) => setOutletName(e.target.value)}
                placeholder="Branch / neighborhood"
                aria-label="Outlet name"
                style={{ width: 150 }}
              />
              <input
                type="text"
                className="store-edit-input mono"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="Period (e.g. Nov 2026)"
                aria-label="Sales period"
                style={{ width: 135 }}
              />
              <button type="submit" className="btn btn-primary">
                <Check size={13} />
                Save
              </button>
              <button type="button" className="btn" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </form>
          )}
        </div>

        <div className="header-controls">
          <div className="segmented" title="Popularity threshold rule">
            <button
              type="button"
              className={popularityFactor === 0.7 ? 'active' : ''}
              onClick={() => onChangeFactor(0.7)}
            >
              70% Rule
            </button>
            <button
              type="button"
              className={popularityFactor === 1 ? 'active' : ''}
              onClick={() => onChangeFactor(1)}
            >
              100% Mean
            </button>
          </div>

          <button type="button" className="btn" onClick={onOpenImportCsv}>
            <Upload size={14} />
            Import POS CSV
          </button>

          <button type="button" className="btn" onClick={onExportCsv}>
            <Download size={14} />
            Export CSV
          </button>

          <button type="button" className="btn btn-primary" onClick={onOpenAddItem}>
            <Plus size={14} />
            Add Item
          </button>
        </div>
      </header>

      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Gross Sales</span>
            <span className="mono">{formatInr(summary.totalUnits)} sold</span>
          </div>
          <div className="kpi-value mono">₹{formatInr(summary.totalRevenue)}</div>
          <div className="kpi-sub">Avg item ₹{formatInr(summary.avgItemPrice)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Net Menu Margin</span>
            <span className="mono">{summary.overallMarginPct.toFixed(1)}%</span>
          </div>
          <div className="kpi-value mono">₹{formatInr(summary.totalProfit)}</div>
          <div className="kpi-sub">COGS &amp; packaging ₹{formatInr(summary.totalCost)}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Weighted Avg CM</span>
            <span className="mono">High-margin line</span>
          </div>
          <div className="kpi-value mono">₹{summary.weightedAvgCm.toFixed(1)}</div>
          <div className="kpi-sub">Cutoff for Stars &amp; Puzzles</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Popularity Bar</span>
            <span className="mono">{summary.popularityThresholdPct.toFixed(1)}% mix</span>
          </div>
          <div className="kpi-value mono">{Math.round(summary.popularityThresholdUnits)} units</div>
          <div className="kpi-sub">
            {summary.quadrantCounts.Star} Stars · {summary.quadrantCounts.Plowhorse} Plowhorses ·{' '}
            {summary.quadrantCounts.Puzzle} Puzzles · {summary.quadrantCounts.Dog} Dogs
          </div>
        </div>
      </section>
    </>
  );
}
