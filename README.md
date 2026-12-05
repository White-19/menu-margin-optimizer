# Café Menu & Margin Matrix Optimizer

A **Python + SQLite** web application implementing the **Kasavana & Smith Menu Engineering Matrix** for café pricing, ingredient sensitivity analysis, and combo bundling — with zero external dependencies (`python3 server.py` runs out of the box).

*(Looking for the React or Node.js versions? See the `react-python` and `nodejs` branches.)*

## Features

- **4-Quadrant Menu Map (Python SVG)**: Plots monthly units sold against contribution margin (₹) to classify every SKU into **Stars**, **Plowhorses**, **Puzzles**, and **Dogs**, using either the standard 70% popularity rule or 100% mean.
- **Dynamic Supplier Costing**: Adjust supplier prices for milk, coffee beans, or packaging and watch every affected menu item's recipe cost, unit margin, and quadrant classification update immediately.
- **Combo Tester**: Pair any high-margin beverage with a food item, configure a bundle discount and conversion volume, and calculate projected AOV lift, break-even discount ceiling, and monthly profit delta. Save combos directly to SQLite.
- **Editable Store Header & POS CSV Import/Export**: Rename the café, outlet, and sales period inline, upload `name,category,selling_price,units_sold` CSV exports, or export the full matrix as CSV.

## Running Locally

```bash
git clone https://github.com/White-19/menu-margin-optimizer.git
cd menu-margin-optimizer
python3 server.py
```

Then open http://localhost:3001.

## Tests

```bash
python3 -m unittest discover -s tests -v
```
