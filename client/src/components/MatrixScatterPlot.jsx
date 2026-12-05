import React, { useMemo, useState } from 'react';

const QUADRANT_COLORS = {
  Star: { fill: '#15803d', bg: 'rgba(220, 252, 231, 0.42)', label: 'STARS' },
  Plowhorse: { fill: '#b45309', bg: 'rgba(254, 243, 199, 0.42)', label: 'PLOWHORSES' },
  Puzzle: { fill: '#1d4ed8', bg: 'rgba(219, 234, 254, 0.42)', label: 'PUZZLES' },
  Dog: { fill: '#b91c1c', bg: 'rgba(254, 226, 226, 0.42)', label: 'DOGS' }
};

export default function MatrixScatterPlot({
  items,
  summary,
  selectedItemId,
  onSelectItem,
  quadrantFilter
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const [showLabels, setShowLabels] = useState(true);

  const width = 720;
  const height = 430;
  const pad = { top: 28, right: 28, bottom: 52, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { xMax, yMin, yMax } = useMemo(() => {
    const units = items.map((i) => i.unitsSold);
    const cms = items.map((i) => i.contributionMargin);
    const maxU = Math.max(...units, summary.popularityThresholdUnits * 1.4, 100);
    const maxCm = Math.max(...cms, summary.weightedAvgCm * 1.3, 120);
    const minCm = Math.min(...cms, 0);
    return {
      xMax: Math.ceil((maxU * 1.12) / 50) * 50,
      yMin: minCm < 0 ? Math.floor(minCm / 20) * 20 : 0,
      yMax: Math.ceil((maxCm * 1.15) / 25) * 25
    };
  }, [items, summary]);

  const xScale = (u) => pad.left + (Math.max(0, u) / xMax) * plotW;
  const yScale = (cm) => pad.top + plotH - ((cm - yMin) / (yMax - yMin || 1)) * plotH;

  const xThresh = xScale(summary.popularityThresholdUnits);
  const yThresh = yScale(summary.weightedAvgCm);

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(xMax * t));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(yMin + (yMax - yMin) * t));

  const labelPlacements = useMemo(() => {
    const placedBoxes = [];
    const pointCenters = items.map((i) => ({
      id: i.id,
      cx: xScale(i.unitsSold),
      cy: yScale(i.contributionMargin)
    }));

    const overlaps = (a, b) =>
      a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

    const placements = new Map();
    // Place selected/high-priority points cleanly and avoid other dots + labels
    const ordered = [...items].sort((a, b) => b.unitsSold - a.unitsSold);

    for (const item of ordered) {
      const cx = xScale(item.unitsSold);
      const cy = yScale(item.contributionMargin);
      const estW = Math.max(46, item.name.length * 6.3);
      const estH = 14;

      const candidates = [
        { x: cx + 11, y: cy + 4, anchor: 'start', box: { x1: cx + 10, y1: cy - 8, x2: cx + 12 + estW, y2: cy + 6 } },
        { x: cx - 11, y: cy + 4, anchor: 'end', box: { x1: cx - 12 - estW, y1: cy - 8, x2: cx - 10, y2: cy + 6 } },
        { x: cx, y: cy - 13, anchor: 'middle', box: { x1: cx - estW / 2, y1: cy - 25, x2: cx + estW / 2, y2: cy - 11 } },
        { x: cx, y: cy + 20, anchor: 'middle', box: { x1: cx - estW / 2, y1: cy + 8, x2: cx + estW / 2, y2: cy + 22 } }
      ];

      let chosen = candidates[0];
      let bestScore = Infinity;

      for (const cand of candidates) {
        let score = 0;
        // Penalize going outside plot area
        if (cand.box.x1 < pad.left + 4) score += 200;
        if (cand.box.x2 > pad.left + plotW - 4) score += 200;
        if (cand.box.y1 < pad.top + 16) score += 120;
        if (cand.box.y2 > pad.top + plotH - 16) score += 120;

        // Penalize overlapping other data dots
        for (const pt of pointCenters) {
          if (pt.id === item.id) continue;
          const dotBox = { x1: pt.cx - 10, y1: pt.cy - 10, x2: pt.cx + 10, y2: pt.cy + 10 };
          if (overlaps(cand.box, dotBox)) score += 100;
        }

        // Penalize overlapping previously placed labels
        for (const prev of placedBoxes) {
          if (overlaps(cand.box, prev)) score += 80;
        }

        if (score < bestScore) {
          bestScore = score;
          chosen = cand;
          if (score === 0) break;
        }
      }

      placedBoxes.push(chosen.box);
      placements.set(item.id, chosen);
    }
    return placements;
  }, [items, xMax, yMin, yMax]);

  const hoveredItem = items.find((i) => i.id === hoveredId) || null;

  return (
    <div className="scatter-wrap">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8
        }}
      >
        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          Click any point to inspect its recipe &amp; pricing action
        </span>
        <label style={{ fontSize: 12, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showLabels}
            onChange={(e) => setShowLabels(e.target.checked)}
          />
          Show item labels
        </label>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="scatter-svg"
        role="img"
        aria-label="Kasavana and Smith 4-Quadrant Menu Engineering Scatter Plot"
      >
        {/* Quadrant Shaded Zones */}
        {/* Top-Left: Puzzles */}
        <rect
          x={pad.left}
          y={pad.top}
          width={Math.max(0, xThresh - pad.left)}
          height={Math.max(0, yThresh - pad.top)}
          fill={QUADRANT_COLORS.Puzzle.bg}
        />
        {/* Top-Right: Stars */}
        <rect
          x={xThresh}
          y={pad.top}
          width={Math.max(0, pad.left + plotW - xThresh)}
          height={Math.max(0, yThresh - pad.top)}
          fill={QUADRANT_COLORS.Star.bg}
        />
        {/* Bottom-Left: Dogs */}
        <rect
          x={pad.left}
          y={yThresh}
          width={Math.max(0, xThresh - pad.left)}
          height={Math.max(0, pad.top + plotH - yThresh)}
          fill={QUADRANT_COLORS.Dog.bg}
        />
        {/* Bottom-Right: Plowhorses */}
        <rect
          x={xThresh}
          y={yThresh}
          width={Math.max(0, pad.left + plotW - xThresh)}
          height={Math.max(0, pad.top + plotH - yThresh)}
          fill={QUADRANT_COLORS.Plowhorse.bg}
        />

        {/* Grid lines */}
        {xTicks.map((tick) => (
          <g key={`xt-${tick}`}>
            <line
              x1={xScale(tick)}
              y1={pad.top}
              x2={xScale(tick)}
              y2={pad.top + plotH}
              stroke="rgba(30,25,21,0.08)"
            />
            <text
              x={xScale(tick)}
              y={pad.top + plotH + 18}
              textAnchor="middle"
              fontSize="11"
              fill="#655b52"
              className="mono"
            >
              {tick}
            </text>
          </g>
        ))}

        {yTicks.map((tick) => (
          <g key={`yt-${tick}`}>
            <line
              x1={pad.left}
              y1={yScale(tick)}
              x2={pad.left + plotW}
              y2={yScale(tick)}
              stroke="rgba(30,25,21,0.08)"
            />
            <text
              x={pad.left - 10}
              y={yScale(tick) + 4}
              textAnchor="end"
              fontSize="11"
              fill="#655b52"
              className="mono"
            >
              ₹{tick}
            </text>
          </g>
        ))}

        {/* Quadrant Watermark Labels */}
        <text x={pad.left + 10} y={pad.top + 18} fontSize="11" fontWeight="700" fill={QUADRANT_COLORS.Puzzle.fill} opacity="0.85">
          PUZZLES (Promote)
        </text>
        <text x={pad.left + plotW - 10} y={pad.top + 18} textAnchor="end" fontSize="11" fontWeight="700" fill={QUADRANT_COLORS.Star.fill} opacity="0.85">
          STARS (Feature)
        </text>
        <text x={pad.left + 10} y={pad.top + plotH - 10} fontSize="11" fontWeight="700" fill={QUADRANT_COLORS.Dog.fill} opacity="0.85">
          DOGS (Rework / Cut)
        </text>
        <text x={pad.left + plotW - 10} y={pad.top + plotH - 10} textAnchor="end" fontSize="11" fontWeight="700" fill={QUADRANT_COLORS.Plowhorse.fill} opacity="0.85">
          PLOWHORSES (Re-price / Bundle)
        </text>

        {/* Threshold Crosshairs */}
        <line
          x1={xThresh}
          y1={pad.top}
          x2={xThresh}
          y2={pad.top + plotH}
          stroke="#4b423b"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <line
          x1={pad.left}
          y1={yThresh}
          x2={pad.left + plotW}
          y2={yThresh}
          stroke="#4b423b"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />

        {/* Threshold Badges */}
        <rect x={xThresh - 34} y={pad.top - 18} width="68" height="16" rx="4" fill="#1e1915" />
        <text x={xThresh} y={pad.top - 7} textAnchor="middle" fontSize="10" fill="#fff" className="mono">
          {Math.round(summary.popularityThresholdUnits)} u
        </text>

        <rect x={pad.left + plotW - 62} y={yThresh - 9} width="60" height="17" rx="4" fill="#1e1915" />
        <text x={pad.left + plotW - 32} y={yThresh + 3} textAnchor="middle" fontSize="10" fill="#fff" className="mono">
          ₹{summary.weightedAvgCm.toFixed(0)}
        </text>

        {/* Axis Border & Titles */}
        <rect
          x={pad.left}
          y={pad.top}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="rgba(30,25,21,0.22)"
        />
        <text
          x={pad.left + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fontSize="12"
          fontWeight="600"
          fill="#4b423b"
        >
          Popularity (Monthly Units Sold) →
        </text>
        <text
          x={18}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fontSize="12"
          fontWeight="600"
          fill="#4b423b"
          transform={`rotate(-90, 18, ${pad.top + plotH / 2})`}
        >
          Unit Contribution Margin (₹) →
        </text>

        {/* Data Points */}
        {items.map((item) => {
          const cx = xScale(item.unitsSold);
          const cy = yScale(item.contributionMargin);
          const color = QUADRANT_COLORS[item.quadrant]?.fill || '#1e1915';
          const isSelected = item.id === selectedItemId;
          const isHovered = item.id === hoveredId;
          const dimmed = quadrantFilter !== 'All' && item.quadrant !== quadrantFilter;
          const r = isSelected || isHovered ? 9 : 7;

          return (
            <g
              key={item.id}
              style={{ cursor: 'pointer', opacity: dimmed ? 0.22 : 1 }}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectItem(item.id)}
            >
              {isSelected && (
                <circle cx={cx} cy={cy} r={14} fill="none" stroke={color} strokeWidth="2" opacity="0.55" />
              )}
              {item.category === 'Beverage' ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={color}
                  stroke="#fff"
                  strokeWidth="2"
                />
              ) : (
                <rect
                  x={cx - r}
                  y={cy - r}
                  width={r * 2}
                  height={r * 2}
                  rx="3"
                  fill={color}
                  stroke="#fff"
                  strokeWidth="2"
                  transform={`rotate(45, ${cx}, ${cy})`}
                />
              )}

              {(showLabels || isHovered || isSelected) && !dimmed && (() => {
                const pos = labelPlacements.get(item.id) || {
                  x: cx + (cx > pad.left + plotW - 110 ? -11 : 11),
                  y: cy + 4,
                  anchor: cx > pad.left + plotW - 110 ? 'end' : 'start'
                };
                return (
                  <text
                    x={pos.x}
                    y={pos.y}
                    textAnchor={pos.anchor}
                    fontSize="11"
                    fontWeight={isSelected || isHovered ? '700' : '500'}
                    fill="#1e1915"
                    style={{ paintOrder: 'stroke', stroke: 'rgba(255,255,255,0.9)', strokeWidth: 3 }}
                  >
                    {item.name}
                  </text>
                );
              })()}
            </g>
          );
        })}
      </svg>

      {hoveredItem && (
        <div
          style={{
            position: 'absolute',
            top: 34,
            left: 74,
            background: 'rgba(30, 25, 21, 0.94)',
            color: '#fff',
            padding: '10px 12px',
            borderRadius: 10,
            fontSize: 12,
            pointerEvents: 'none',
            maxWidth: 270,
            boxShadow: '0 8px 20px rgba(0,0,0,0.2)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontWeight: 600 }}>
            <span>{hoveredItem.name}</span>
            <span>{hoveredItem.quadrant}</span>
          </div>
          <div style={{ marginTop: 4, color: '#e5ddd0', fontSize: 11.5 }} className="mono">
            Price ₹{hoveredItem.sellingPrice} · Cost ₹{hoveredItem.recipeCost.toFixed(1)} · CM ₹
            {hoveredItem.contributionMargin.toFixed(1)} ({hoveredItem.marginPct.toFixed(1)}%)
          </div>
          <div style={{ marginTop: 3, color: '#d4c8b5', fontSize: 11.5 }}>
            {hoveredItem.unitsSold} units/mo · {hoveredItem.action}
          </div>
        </div>
      )}

      <div className="scatter-legend">
        <div className="legend-group">
          <span className="legend-item">
            <span className="dot-swatch" style={{ background: QUADRANT_COLORS.Star.fill }} />
            Star
          </span>
          <span className="legend-item">
            <span className="dot-swatch" style={{ background: QUADRANT_COLORS.Plowhorse.fill }} />
            Plowhorse
          </span>
          <span className="legend-item">
            <span className="dot-swatch" style={{ background: QUADRANT_COLORS.Puzzle.fill }} />
            Puzzle
          </span>
          <span className="legend-item">
            <span className="dot-swatch" style={{ background: QUADRANT_COLORS.Dog.fill }} />
            Dog
          </span>
        </div>
        <div className="legend-group">
          <span>● Beverage</span>
          <span>◆ Food</span>
        </div>
      </div>
    </div>
  );
}
