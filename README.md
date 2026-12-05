# Café Menu & Margin Matrix Optimizer

A full-stack **React + Python + SQLite** application implementing the **Kasavana & Smith Menu Engineering Matrix** for café pricing, ingredient sensitivity analysis, and combo bundling.

*(Looking for the earlier Node.js/Express backend? Check the `nodejs` branch.)*

## Features

- **4-Quadrant Interactive Menu Map**: Plots monthly units sold against contribution margin (₹) to classify every SKU into **Stars**, **Plowhorses**, **Puzzles**, and **Dogs**, using either the standard 70% popularity rule or 100% mean.
- **Dynamic Supplier Costing**: Adjust supplier prices for milk, coffee beans, or packaging and watch every affected menu item's recipe cost, unit margin, and quadrant classification update immediately.
- **Combo Tester**: Pair any high-margin beverage with a food item, configure a bundle discount and conversion volume, and calculate projected AOV lift, break-even discount ceiling, and monthly profit delta. Save combos directly to SQLite.
- **Editable Store Header & POS CSV Import/Export**: Rename the café, outlet, and sales period inline, upload `name,category,selling_price,units_sold` CSV exports, or export the full matrix as CSV.

## Running Locally (Zero Python Dependencies Required)

Uses Python 3's standard library (`http.server` + `sqlite3`) for the backend and Vite + React for the frontend.

```bash
git clone https://github.com/White-19/menu-margin-optimizer.git
cd menu-margin-optimizer

# Build the React frontend
npm --prefix client install
npm --prefix client run build

# Start the Python + SQLite server
python3 server.py
```

Then open http://localhost:3001.

### Development Mode (Hot Reload)

Run the Python API server and Vite dev server in two terminals:

```bash
python3 server.py
```

```bash
npm --prefix client run dev
```

Open http://localhost:5173 (API requests proxy to port `3001`).

## Tests

```bash
python3 -m unittest discover -s tests
```
