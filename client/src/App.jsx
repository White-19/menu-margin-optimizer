import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Calculator, Layers } from 'lucide-react';
import { api } from './api.js';
import HeaderBar from './components/HeaderBar.jsx';
import MatrixScatterPlot from './components/MatrixScatterPlot.jsx';
import RecipeCostPanel from './components/RecipeCostPanel.jsx';
import ComboSimulator from './components/ComboSimulator.jsx';
import MenuTable from './components/MenuTable.jsx';
import AddItemModal from './components/AddItemModal.jsx';
import ImportCsvModal from './components/ImportCsvModal.jsx';

export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [popularityFactor, setPopularityFactor] = useState(0.7);
  const [quadrantFilter, setQuadrantFilter] = useState('All');
  const [activeTab, setActiveTab] = useState('costing');
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const debounceTimers = useRef(new Map());

  const loadMatrix = useCallback(
    async (factor = popularityFactor) => {
      try {
        const res = await api.getMatrix(factor);
        setData(res);
        setSelectedItemId((prev) =>
          res.items.some((i) => i.id === prev) ? prev : res.items[0]?.id || null
        );
        setError('');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [popularityFactor]
  );

  useEffect(() => {
    loadMatrix(popularityFactor);
  }, [popularityFactor, loadMatrix]);

  function handleChangeIngredient(ingredientId, newPrice) {
    // Optimistically update slider state immediately, then persist + refresh matrix
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ingredients: prev.ingredients.map((ing) =>
          ing.id === ingredientId ? { ...ing, unit_price: newPrice } : ing
        )
      };
    });

    const existing = debounceTimers.current.get(ingredientId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(async () => {
      try {
        await api.updateIngredientPrice(ingredientId, newPrice);
        await loadMatrix(popularityFactor);
      } catch (err) {
        setError(err.message);
      }
    }, 90);
    debounceTimers.current.set(ingredientId, timer);
  }

  async function handleResetIngredients() {
    await api.resetIngredients();
    await loadMatrix(popularityFactor);
  }

  async function handleUpdateItem(id, payload) {
    await api.updateMenuItem(id, payload);
    await loadMatrix(popularityFactor);
  }

  async function handleCreateItem(payload) {
    const res = await api.createMenuItem(payload);
    await loadMatrix(popularityFactor);
    if (res?.id) setSelectedItemId(res.id);
  }

  async function handleDeleteItem(id, name) {
    if (!window.confirm(`Remove "${name}" from the menu?`)) return;
    await api.deleteMenuItem(id);
    await loadMatrix(popularityFactor);
  }

  async function handleSaveCombo(payload) {
    await api.saveCombo(payload);
    await loadMatrix(popularityFactor);
  }

  async function handleDeleteCombo(id) {
    await api.deleteCombo(id);
    await loadMatrix(popularityFactor);
  }

  async function handleSaveSettings(payload) {
    await api.updateSettings(payload);
    await loadMatrix(popularityFactor);
  }

  async function handleImportCsv(rows) {
    await api.importMenuCsv(rows);
    await loadMatrix(popularityFactor);
  }

  function handleExportCsv() {
    if (!data?.items?.length) return;
    const headers = [
      'Name',
      'Category',
      'Quadrant',
      'Selling Price (INR)',
      'Recipe Cost (INR)',
      'Contribution Margin (INR)',
      'Margin %',
      'Units Sold',
      'Total Profit (INR)',
      'Recommended Action'
    ];
    const rows = data.items.map((i) => [
      `"${i.name.replace(/"/g, '""')}"`,
      i.category,
      i.quadrant,
      i.sellingPrice,
      i.recipeCost.toFixed(2),
      i.contributionMargin.toFixed(2),
      i.marginPct.toFixed(1),
      i.unitsSold,
      i.totalProfit.toFixed(2),
      `"${i.action}: ${i.recommendation.replace(/"/g, '""')}"`
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cafe-menu-engineering-matrix.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !data) {
    return (
      <div className="app-shell">
        <p style={{ color: 'var(--ink-muted)' }}>Loading café menu matrix...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="app-shell">
        <p style={{ color: 'var(--dog)' }}>Error: {error}</p>
      </div>
    );
  }

  const filteredItems =
    quadrantFilter === 'All'
      ? data.items
      : data.items.filter((i) => i.quadrant === quadrantFilter);

  const selectedItem = data.items.find((i) => i.id === selectedItemId) || null;

  return (
    <div className="app-shell">
      <HeaderBar
        settings={data.settings}
        summary={data.summary}
        popularityFactor={popularityFactor}
        onChangeFactor={setPopularityFactor}
        onSaveSettings={handleSaveSettings}
        onExportCsv={handleExportCsv}
        onOpenImportCsv={() => setShowImportModal(true)}
        onOpenAddItem={() => setShowAddModal(true)}
      />

      {error && (
        <div
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 8,
            background: 'var(--dog-bg)',
            color: 'var(--dog)',
            fontSize: 13
          }}
        >
          {error}
        </div>
      )}

      <div className="workspace-grid">
        {/* Left: 4-Quadrant Interactive Scatter Plot + Selected Item Recipe Breakdown */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Menu Map</h2>
              <p className="card-subtitle">
                Units sold vs. unit margin (₹)
              </p>
            </div>

            <div className="filter-pills">
              {['All', 'Star', 'Plowhorse', 'Puzzle', 'Dog'].map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`pill ${quadrantFilter === q ? 'active' : ''}`}
                  onClick={() => setQuadrantFilter(q)}
                >
                  {q}
                  {q !== 'All' && (
                    <span className="mono" style={{ fontSize: 11 }}>
                      {data.summary.quadrantCounts[q]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="card-body">
            <MatrixScatterPlot
              items={data.items}
              summary={data.summary}
              selectedItemId={selectedItemId}
              onSelectItem={setSelectedItemId}
              quadrantFilter={quadrantFilter}
            />

            {selectedItem && (
              <div className="detail-banner">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 14.5 }}>{selectedItem.name}</strong>
                    <span className={`q-badge q-${selectedItem.quadrant}`}>
                      {selectedItem.quadrant}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--ink-subtle)' }}>
                      {selectedItem.category}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 12.5 }}>
                    Price ₹{selectedItem.sellingPrice} − Cost ₹{selectedItem.recipeCost.toFixed(1)} ={' '}
                    <strong>CM ₹{selectedItem.contributionMargin.toFixed(1)}</strong> (
                    {selectedItem.marginPct.toFixed(1)}%)
                  </div>
                </div>

                <p style={{ margin: '6px 0 8px', fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  <strong>{selectedItem.action}:</strong> {selectedItem.recommendation}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {selectedItem.ingredients.map((ing) => (
                    <span
                      key={ing.ingredientId}
                      className="mono"
                      style={{
                        fontSize: 11.5,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        padding: '3px 8px'
                      }}
                    >
                      {ing.name}: {ing.quantity}
                      {ing.unit} (₹{ing.lineCost.toFixed(1)})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Dynamic Recipe Costing Calculator & Combo Bundle Simulator */}
        <div className="card">
          <div className="side-tabs">
            <button
              type="button"
              className={`side-tab ${activeTab === 'costing' ? 'active' : ''}`}
              onClick={() => setActiveTab('costing')}
            >
              <Calculator size={15} />
              Supplier Costs
            </button>
            <button
              type="button"
              className={`side-tab ${activeTab === 'combos' ? 'active' : ''}`}
              onClick={() => setActiveTab('combos')}
            >
              <Layers size={15} />
              Combo Tester
            </button>
          </div>

          <div className="card-body">
            {activeTab === 'costing' ? (
              <RecipeCostPanel
                ingredients={data.ingredients}
                items={data.items}
                onChangeIngredient={handleChangeIngredient}
                onResetIngredients={handleResetIngredients}
              />
            ) : (
              <ComboSimulator
                items={data.items}
                defaults={data.defaults}
                savedCombos={data.combos}
                onSaveCombo={handleSaveCombo}
                onDeleteCombo={handleDeleteCombo}
              />
            )}
          </div>
        </div>
      </div>

      <MenuTable
        items={filteredItems}
        selectedItemId={selectedItemId}
        onSelectItem={setSelectedItemId}
        onUpdateItem={handleUpdateItem}
        onDeleteItem={handleDeleteItem}
      />

      {showAddModal && (
        <AddItemModal
          ingredients={data.ingredients}
          onClose={() => setShowAddModal(false)}
          onCreate={handleCreateItem}
        />
      )}

      {showImportModal && (
        <ImportCsvModal
          onClose={() => setShowImportModal(false)}
          onImport={handleImportCsv}
        />
      )}
    </div>
  );
}
