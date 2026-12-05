const state = {
  popularityFactor: 0.7,
  quadrantFilter: 'All',
  selectedItemId: null,
  showLabels: true,
  sortKey: 'totalProfit',
  sortDir: 'desc',
  baselineOrders: window.__INIT_STATE__?.baselineOrders || 2400,
  timers: new Map()
};

async function apiFetch(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function showError(msg) {
  const el = document.getElementById('error-banner');
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

async function refreshFragments() {
  const q = new URLSearchParams({
    popularityFactor: state.popularityFactor,
    quadrantFilter: state.quadrantFilter,
    selectedItemId: state.selectedItemId || '',
    showLabels: state.showLabels ? '1' : '0',
    sortKey: state.sortKey,
    sortDir: state.sortDir
  });
  const data = await apiFetch(`/api/fragments?${q}`);
  document.getElementById('header-container').innerHTML = data.headerHtml;
  document.getElementById('filter-pills').innerHTML = data.filterPillsHtml;
  document.getElementById('svg-container').innerHTML = data.svgHtml;
  document.getElementById('detail-container').innerHTML = data.detailHtml;
  document.getElementById('panel-costing').innerHTML = data.costingHtml;
  document.getElementById('menu-table-body').innerHTML = data.tableRowsHtml;
  document.getElementById('saved-combos-container').innerHTML = data.savedCombosHtml;
  bindDynamicEvents();
  runComboSim();
}

async function runComboSim() {
  const beverageId = Number(document.getElementById('combo-bev').value);
  const foodId = Number(document.getElementById('combo-food').value);
  if (!beverageId || !foodId) return;
  const discountPct = Number(document.getElementById('combo-disc').value);
  const monthlyComboOrders = Number(document.getElementById('combo-orders').value) || 1;
  const baselineAov = Number(document.getElementById('combo-aov').value) || 265;
  document.getElementById('combo-disc-val').textContent = discountPct;

  const { simulation: s } = await apiFetch('/api/combos/simulate', {
    method: 'POST',
    body: JSON.stringify({
      beverageId, foodId, discountPct, monthlyComboOrders, baselineAov, baselineOrders: state.baselineOrders
    })
  });

  const badgeCls = s.verdict === 'Strong lift' || s.verdict === 'Accretive' ? 'q-Star' : s.verdict === 'Margin-dilutive' ? 'q-Plowhorse' : 'q-Dog';
  const profitCol = s.monthlyIncrementalProfit >= 0 ? 'var(--star)' : 'var(--dog)';
  const sign = s.monthlyIncrementalProfit >= 0 ? '+' : '';
  document.getElementById('combo-result-container').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div>
        <div style="font-size:12px;color:var(--ink-muted)">Standalone ₹${s.combinedStandalonePrice} → Bundle Price</div>
        <div style="font-size:21px;font-weight:700" class="mono">₹${s.bundlePrice.toFixed(0)} <span style="font-size:12.5px;font-weight:500;color:var(--ink-muted)">(save ₹${s.discountAmount.toFixed(0)})</span></div>
      </div>
      <span class="q-badge ${badgeCls}">${s.verdict}</span>
    </div>
    <div class="combo-metrics">
      <div class="combo-stat"><div class="combo-stat-label">Projected AOV Lift</div><div class="combo-stat-value mono">₹${s.baselineAov.toFixed(0)} → ₹${s.projectedAov.toFixed(1)}</div><div style="font-size:11.5px;color:var(--star)" class="mono">+₹${s.aovLiftRs.toFixed(1)} (+${s.aovLiftPct.toFixed(1)}%)</div></div>
      <div class="combo-stat"><div class="combo-stat-label">Bundle Margin</div><div class="combo-stat-value mono">₹${s.bundleCm.toFixed(0)} (${s.bundleMarginPct.toFixed(1)}%)</div><div style="font-size:11.5px;color:var(--ink-muted)" class="mono">Cost ₹${s.bundleCost.toFixed(0)} · Break-even ≤ ${s.breakEvenDiscountPct.toFixed(1)}%</div></div>
      <div class="combo-stat"><div class="combo-stat-label">Monthly Profit Delta</div><div class="combo-stat-value mono" style="color:${profitCol}">${sign}₹${Math.round(s.monthlyIncrementalProfit).toLocaleString('en-IN')}</div><div style="font-size:11.5px;color:var(--ink-muted)">vs solo drink orders</div></div>
      <div class="combo-stat"><div class="combo-stat-label">Monthly Revenue Lift</div><div class="combo-stat-value mono">+₹${Math.round(s.monthlyIncrementalRevenue).toLocaleString('en-IN')}</div><div style="font-size:11.5px;color:var(--ink-muted)">${s.monthlyComboOrders} combos/mo</div></div>
    </div>`;
}

function bindDynamicEvents() {
  const openEdit = () => {
    document.getElementById('store-view-box').classList.add('hidden');
    document.getElementById('store-edit-form').classList.remove('hidden');
  };
  document.getElementById('btn-edit-store')?.addEventListener('click', openEdit);
  document.getElementById('store-title-click')?.addEventListener('click', openEdit);
  document.getElementById('store-period-click')?.addEventListener('click', openEdit);
  document.getElementById('btn-cancel-store')?.addEventListener('click', () => {
    document.getElementById('store-edit-form').classList.add('hidden');
    document.getElementById('store-view-box').classList.remove('hidden');
  });
  document.getElementById('store-edit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(fd)) });
    await refreshFragments();
  });

  document.querySelectorAll('.factor-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.popularityFactor = Number(btn.dataset.factor);
      await refreshFragments();
    });
  });

  document.getElementById('btn-open-add')?.addEventListener('click', () => document.getElementById('add-modal').classList.remove('hidden'));
  document.getElementById('btn-open-import')?.addEventListener('click', () => document.getElementById('import-modal').classList.remove('hidden'));
  document.getElementById('btn-export-csv')?.addEventListener('click', async () => {
    const data = await apiFetch(`/api/matrix?popularityFactor=${state.popularityFactor}`);
    const headers = ['Name', 'Category', 'Quadrant', 'Price', 'Recipe Cost', 'CM', 'Margin %', 'Units Sold', 'Total Profit', 'Action'];
    const rows = data.items.map((i) => [`"${i.name}"`, i.category, i.quadrant, i.sellingPrice, i.recipeCost, i.contributionMargin, i.marginPct, i.unitsSold, i.totalProfit, `"${i.action}"`].join(','));
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cafe-menu-engineering-matrix.csv';
    a.click();
  });

  document.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.quadrantFilter = btn.dataset.quadrant;
      await refreshFragments();
    });
  });

  const tooltip = document.getElementById('chart-tooltip');
  document.querySelectorAll('.chart-point').forEach((g) => {
    g.addEventListener('click', async () => {
      state.selectedItemId = Number(g.dataset.itemId);
      await refreshFragments();
    });
    g.addEventListener('mouseenter', () => {
      const d = g.dataset;
      tooltip.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;font-weight:600"><span>${d.name}</span><span>${d.quadrant}</span></div>
        <div class="mono" style="margin-top:4px;color:#e5ddd0;font-size:11.5px">Price ₹${d.price} · Cost ₹${d.cost} · CM ₹${d.cm} (${d.margin}%)</div>
        <div style="margin-top:3px;color:#d4c8b5;font-size:11.5px">${d.units} units/mo · ${d.action}</div>`;
      tooltip.classList.remove('hidden');
    });
    g.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));
  });

  document.querySelectorAll('.ing-slider, .ing-num').forEach((inp) => {
    inp.addEventListener('input', () => {
      const id = Number(inp.dataset.ingId);
      const val = Number(inp.value);
      if (!Number.isFinite(val) || val < 0) return;
      document.querySelectorAll(`[data-ing-id="${id}"].ing-slider, [data-ing-id="${id}"].ing-num`).forEach((peer) => {
        if (peer !== inp) peer.value = val;
      });
      clearTimeout(state.timers.get(id));
      state.timers.set(id, setTimeout(async () => {
        try {
          await apiFetch(`/api/ingredients/${id}`, { method: 'PATCH', body: JSON.stringify({ unitPrice: val }) });
          await refreshFragments();
        } catch (err) { showError(err.message); }
      }, 90));
    });
  });

  document.getElementById('btn-reset-ingredients')?.addEventListener('click', async () => {
    await apiFetch('/api/ingredients/reset', { method: 'POST' });
    await refreshFragments();
  });

  document.querySelectorAll('.ledger-row').forEach((tr) => {
    tr.addEventListener('click', async (e) => {
      if (e.target.closest('.no-row-select')) return;
      state.selectedItemId = Number(tr.dataset.itemId);
      await refreshFragments();
    });
  });

  document.querySelectorAll('.edit-price, .edit-units').forEach((inp) => {
    const commit = async () => {
      const val = Number(inp.value);
      const orig = Number(inp.dataset.orig);
      if (!Number.isFinite(val) || val === orig) return;
      const body = inp.classList.contains('edit-price') ? { sellingPrice: val } : { unitsSold: Math.round(val) };
      await apiFetch(`/api/menu-items/${inp.dataset.itemId}`, { method: 'PATCH', body: JSON.stringify(body) });
      await refreshFragments();
    };
    inp.addEventListener('blur', commit);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
  });

  document.querySelectorAll('.btn-del-item').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm(`Remove "${btn.dataset.name}" from the menu?`)) return;
      await apiFetch(`/api/menu-items/${btn.dataset.itemId}`, { method: 'DELETE' });
      await refreshFragments();
    });
  });

  document.querySelectorAll('.btn-del-combo').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiFetch(`/api/combos/${btn.dataset.comboId}`, { method: 'DELETE' });
      await refreshFragments();
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindDynamicEvents();
  runComboSim();

  document.getElementById('toggle-labels').addEventListener('change', async (e) => {
    state.showLabels = e.target.checked;
    await refreshFragments();
  });

  document.querySelectorAll('.side-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.side-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const isCost = tab.dataset.tab === 'costing';
      document.getElementById('panel-costing').classList.toggle('hidden', !isCost);
      document.getElementById('panel-combos').classList.toggle('hidden', isCost);
    });
  });

  ['combo-bev', 'combo-food', 'combo-disc', 'combo-orders', 'combo-aov'].forEach((id) => {
    document.getElementById(id).addEventListener('input', runComboSim);
  });

  document.getElementById('save-combo-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bevEl = document.getElementById('combo-bev');
    const foodEl = document.getElementById('combo-food');
    const nameInput = document.getElementById('combo-name');
    const name = nameInput.value.trim() || `${bevEl.selectedOptions[0].text.split(' (')[0]} + ${foodEl.selectedOptions[0].text.split(' (')[0]}`;
    await apiFetch('/api/combos', {
      method: 'POST',
      body: JSON.stringify({
        name,
        beverageId: Number(bevEl.value),
        foodId: Number(foodEl.value),
        discountPct: Number(document.getElementById('combo-disc').value),
        monthlyComboOrders: Number(document.getElementById('combo-orders').value)
      })
    });
    nameInput.value = '';
    await refreshFragments();
  });

  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', async () => {
      const key = th.dataset.sort;
      state.sortDir = state.sortKey === key && state.sortDir === 'desc' ? 'asc' : 'desc';
      state.sortKey = key;
      await refreshFragments();
    });
  });

  const closeAdd = () => document.getElementById('add-modal').classList.add('hidden');
  document.getElementById('btn-close-add').addEventListener('click', closeAdd);
  document.getElementById('btn-cancel-add').addEventListener('click', closeAdd);
  document.getElementById('btn-add-ing-row').addEventListener('click', () => {
    const tpl = document.getElementById('ing-options-tpl').innerHTML;
    const row = document.createElement('div');
    row.className = 'recipe-row-grid';
    row.innerHTML = `<select class="rec-ing">${tpl}</select><input type="number" class="num-input rec-qty" min="0.1" step="any" value="1" /><button type="button" class="btn-ghost btn-rm-rec" style="padding:6px">✕</button>`;
    row.querySelector('.btn-rm-rec').addEventListener('click', () => row.remove());
    document.getElementById('recipe-rows').appendChild(row);
  });
  document.querySelectorAll('.btn-rm-rec').forEach((b) => b.addEventListener('click', () => b.closest('.recipe-row-grid').remove()));

  document.getElementById('add-item-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const recipe = [...document.querySelectorAll('#recipe-rows .recipe-row-grid')].map((r) => ({
      ingredientId: Number(r.querySelector('.rec-ing').value),
      quantity: Number(r.querySelector('.rec-qty').value)
    }));
    try {
      const res = await apiFetch('/api/menu-items', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('new-name').value.trim(),
          category: document.getElementById('new-cat').value,
          sellingPrice: Number(document.getElementById('new-price').value),
          unitsSold: Number(document.getElementById('new-units').value),
          description: document.getElementById('new-desc').value.trim(),
          recipe
        })
      });
      state.selectedItemId = res.id;
      closeAdd();
      await refreshFragments();
    } catch (err) {
      const errEl = document.getElementById('add-error');
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  const closeImp = () => document.getElementById('import-modal').classList.add('hidden');
  document.getElementById('btn-close-import').addEventListener('click', closeImp);
  document.getElementById('btn-cancel-import').addEventListener('click', closeImp);
  document.getElementById('csv-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { document.getElementById('csv-text').value = String(reader.result || ''); };
    reader.readAsText(file);
  });
  document.getElementById('import-csv-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const lines = document.getElementById('csv-text').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const start = lines[0] && /name/i.test(lines[0]) ? 1 : 0;
    const rows = lines.slice(start).map((l) => l.split(',').map((p) => p.replace(/^"|"$/g, '').trim())).filter((p) => p.length >= 4).map(([name, cat, price, units]) => ({
      name, category: /^food$/i.test(cat) ? 'Food' : 'Beverage', sellingPrice: Number(price), unitsSold: Math.round(Number(units))
    }));
    await apiFetch('/api/menu-items/import', { method: 'POST', body: JSON.stringify({ rows }) });
    closeImp();
    await refreshFragments();
  });
});
