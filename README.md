# Café Menu & Margin Matrix Optimizer

A full-stack **React + Node.js + SQLite** application implementing the **Kasavana & Smith Menu Engineering Matrix** for café pricing, ingredient sensitivity analysis, and combo bundling.

## Features

- **4-Quadrant Interactive Scatter Plot**: Plots monthly units sold against contribution margin (₹) to classify every SKU into **Stars**, **Plowhorses**, **Puzzles**, and **Dogs**, using either the standard 70% popularity rule or 100% mean.
- **Dynamic Recipe Costing Calculator**: Adjust supplier prices for milk, coffee beans, or packaging and watch every affected menu item's recipe cost, unit margin, and quadrant classification update immediately.
- **Combo Bundle Simulator**: Pair any high-margin beverage with a lower-margin food item, configure a bundle discount and conversion volume, and calculate projected AOV lift, break-even discount ceiling, and monthly profit delta. Save combos directly to SQLite.
- **Inline Menu Editing & CSV Export**: Edit item selling prices or monthly sales volumes inline, add custom menu items with ingredient recipes, and export the current matrix as CSV.

## Running Locally

```bash
npm install
npm --prefix client install
npm run dev
```

- Frontend (Vite + React): `http://localhost:5173`
- Backend API (Node.js + Express + SQLite): `http://localhost:3001`

## Tests

```bash
npm test
```
