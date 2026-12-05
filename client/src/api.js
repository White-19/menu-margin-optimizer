const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getMatrix: (popularityFactor = 0.7) =>
    request(`/matrix?popularityFactor=${encodeURIComponent(popularityFactor)}`),
  updateSettings: (payload) =>
    request('/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),
  importMenuCsv: (rows) =>
    request('/menu-items/import', {
      method: 'POST',
      body: JSON.stringify({ rows })
    }),
  updateIngredientPrice: (id, unitPrice) =>
    request(`/ingredients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ unitPrice })
    }),
  resetIngredients: () =>
    request('/ingredients/reset', { method: 'POST' }),
  createMenuItem: (payload) =>
    request('/menu-items', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateMenuItem: (id, payload) =>
    request(`/menu-items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),
  deleteMenuItem: (id) =>
    request(`/menu-items/${id}`, { method: 'DELETE' }),
  simulateCombo: (payload) =>
    request('/combos/simulate', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  saveCombo: (payload) =>
    request('/combos', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  deleteCombo: (id) =>
    request(`/combos/${id}`, { method: 'DELETE' })
};
