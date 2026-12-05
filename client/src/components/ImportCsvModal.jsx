import React, { useMemo, useState } from 'react';
import { Upload, X } from 'lucide-react';

const SAMPLE_CSV = `name,category,selling_price,units_sold
Iced Latte,Beverage,245,540
Classic Butter Croissant,Food,165,410
Cortado,Beverage,185,260`;

function parseCsvText(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const rows = [];
  const startIdx = /name/i.test(lines[0]) && /price|units/i.test(lines[0]) ? 1 : 0;

  for (let i = startIdx; i < lines.length; i += 1) {
    const parts = lines[i].split(',').map((p) => p.replace(/^"|"$/g, '').trim());
    if (parts.length < 4) continue;
    const [name, rawCat, rawPrice, rawUnits] = parts;
    const category = /^food$/i.test(rawCat) ? 'Food' : 'Beverage';
    const sellingPrice = Number(rawPrice);
    const unitsSold = Math.round(Number(rawUnits));
    if (name && Number.isFinite(sellingPrice) && sellingPrice > 0 && Number.isInteger(unitsSold) && unitsSold >= 0) {
      rows.push({ name, category, sellingPrice, unitsSold });
    }
  }
  return rows;
}

export default function ImportCsvModal({ onClose, onImport }) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parsedRows = useMemo(() => parseCsvText(csvText), [csvText]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!parsedRows.length) {
      setError('No valid rows found. Format: name,category,selling_price,units_sold');
      return;
    }
    setSubmitting(true);
    try {
      await onImport(parsedRows);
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
            <h2 className="card-title">Import POS Sales CSV</h2>
            <p className="card-subtitle">
              Updates existing items by name or adds new SKUs (`name,category,selling_price,units_sold`).
            </p>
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

          <div style={{ marginBottom: 10 }}>
            <label
              htmlFor="csv-upload"
              className="btn"
              style={{ display: 'inline-flex', cursor: 'pointer' }}
            >
              <Upload size={13} />
              Choose .csv file
            </label>
            <input
              id="csv-upload"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
          </div>

          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="mono"
            style={{
              width: '100%',
              border: '1px solid var(--border-strong)',
              borderRadius: 8,
              padding: 10,
              fontSize: 12,
              background: '#fcfaf7',
              color: 'var(--ink)'
            }}
          />

          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--ink-muted)' }}>
            Parsed <strong className="mono">{parsedRows.length}</strong> valid rows ready to import.
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !parsedRows.length}>
              {submitting ? 'Importing...' : `Import ${parsedRows.length} Rows`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
