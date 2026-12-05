export const QUADRANT_META = {
  Star: {
    label: 'Star',
    summary: 'High popularity, high margin',
    action: 'Feature prominently',
    guidance: 'Protect recipe consistency and place at visual focal points on the menu board.'
  },
  Plowhorse: {
    label: 'Plowhorse',
    summary: 'High popularity, low margin',
    action: 'Re-price or pair',
    guidance: 'Test a modest price lift, trim ingredient cost, or bundle with a high-margin drink.'
  },
  Puzzle: {
    label: 'Puzzle',
    summary: 'Low popularity, high margin',
    action: 'Promote & upsell',
    guidance: 'Spotlight with staff recommendations, tasting notes, or limited-time menu callouts.'
  },
  Dog: {
    label: 'Dog',
    summary: 'Low popularity, low margin',
    action: 'Rework or cut',
    guidance: 'Simplify prep cost, raise price significantly, or retire to reduce SKU clutter.'
  }
};

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/**
 * Compute full Kasavana & Smith Menu Engineering Matrix from raw DB rows.
 */
export function computeMenuMatrix(rawItems, recipeRows, { popularityFactor = 0.7 } = {}) {
  const recipeMap = new Map();
  for (const row of recipeRows) {
    if (!recipeMap.has(row.menu_item_id)) {
      recipeMap.set(row.menu_item_id, []);
    }
    recipeMap.get(row.menu_item_id).push({
      ingredientId: row.ingredient_id,
      name: row.ingredient_name,
      category: row.ingredient_category,
      unit: row.unit,
      quantity: row.quantity,
      unitPrice: row.unit_price,
      defaultUnitPrice: row.default_unit_price,
      lineCost: round2(row.quantity * row.unit_price)
    });
  }

  const enriched = rawItems.map((item) => {
    const ingredients = recipeMap.get(item.id) || [];
    const recipeCost = round2(ingredients.reduce((acc, ing) => acc + ing.quantity * ing.unitPrice, 0));
    const baseRecipeCost = round2(
      ingredients.reduce((acc, ing) => acc + ing.quantity * ing.defaultUnitPrice, 0)
    );
    const sellingPrice = Number(item.selling_price);
    const unitsSold = Number(item.units_sold);
    const contributionMargin = round2(sellingPrice - recipeCost);
    const baseContributionMargin = round2(sellingPrice - baseRecipeCost);
    const marginPct = sellingPrice > 0 ? round2((contributionMargin / sellingPrice) * 100) : 0;
    const foodCostPct = sellingPrice > 0 ? round2((recipeCost / sellingPrice) * 100) : 0;
    const totalRevenue = round2(sellingPrice * unitsSold);
    const totalProfit = round2(contributionMargin * unitsSold);

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description || '',
      sellingPrice,
      unitsSold,
      recipeCost,
      baseRecipeCost,
      costDelta: round2(recipeCost - baseRecipeCost),
      contributionMargin,
      baseContributionMargin,
      marginDelta: round2(contributionMargin - baseContributionMargin),
      marginPct,
      foodCostPct,
      totalRevenue,
      totalProfit,
      ingredients
    };
  });

  const itemCount = enriched.length;
  const totalUnits = enriched.reduce((sum, i) => sum + i.unitsSold, 0);
  const totalRevenue = round2(enriched.reduce((sum, i) => sum + i.totalRevenue, 0));
  const totalProfit = round2(enriched.reduce((sum, i) => sum + i.totalProfit, 0));
  const totalCost = round2(enriched.reduce((sum, i) => sum + i.recipeCost * i.unitsSold, 0));

  const weightedAvgCm = totalUnits > 0 ? round2(totalProfit / totalUnits) : 0;
  const popularityThresholdPct = itemCount > 0 ? round2((100 / itemCount) * popularityFactor) : 0;
  const popularityThresholdUnits = itemCount > 0 ? round2((totalUnits / itemCount) * popularityFactor) : 0;
  const avgSellingPrice = totalUnits > 0 ? round2(totalRevenue / totalUnits) : 0;

  const items = enriched.map((item) => {
    const mixPct = totalUnits > 0 ? round2((item.unitsSold / totalUnits) * 100) : 0;
    const isHighPop = item.unitsSold >= popularityThresholdUnits;
    const isHighCm = item.contributionMargin >= weightedAvgCm;

    let quadrant = 'Dog';
    if (isHighPop && isHighCm) quadrant = 'Star';
    else if (isHighPop && !isHighCm) quadrant = 'Plowhorse';
    else if (!isHighPop && isHighCm) quadrant = 'Puzzle';

    const meta = QUADRANT_META[quadrant];
    const cmGap = round2(weightedAvgCm - item.contributionMargin);
    let specificTip = meta.guidance;
    if (quadrant === 'Plowhorse' && cmGap > 0) {
      specificTip = `Needs +₹${Math.ceil(cmGap)} in price or cost savings to cross the ₹${weightedAvgCm.toFixed(0)} margin benchmark.`;
    } else if (quadrant === 'Puzzle' && popularityThresholdUnits > item.unitsSold) {
      const unitGap = Math.ceil(popularityThresholdUnits - item.unitsSold);
      specificTip = `Already beats the margin benchmark by ₹${Math.abs(cmGap).toFixed(0)}/unit — needs +${unitGap} monthly orders to become a Star.`;
    }

    return {
      ...item,
      mixPct,
      quadrant,
      action: meta.action,
      recommendation: specificTip
    };
  });

  const quadrantCounts = {
    Star: items.filter((i) => i.quadrant === 'Star').length,
    Plowhorse: items.filter((i) => i.quadrant === 'Plowhorse').length,
    Puzzle: items.filter((i) => i.quadrant === 'Puzzle').length,
    Dog: items.filter((i) => i.quadrant === 'Dog').length
  };

  return {
    summary: {
      itemCount,
      totalUnits,
      totalRevenue,
      totalProfit,
      totalCost,
      overallMarginPct: totalRevenue > 0 ? round2((totalProfit / totalRevenue) * 100) : 0,
      weightedAvgCm,
      popularityThresholdUnits,
      popularityThresholdPct,
      popularityFactor,
      avgItemPrice: avgSellingPrice,
      quadrantCounts
    },
    items
  };
}

/**
 * Simulate pairing a high-margin beverage with a lower-margin food item.
 * Estimates bundle economics and impact on cafe Average Order Value (AOV).
 */
export function simulateCombo({
  beverage,
  food,
  discountPct = 10,
  monthlyComboOrders = 80,
  baselineAov = 265,
  baselineMonthlyOrders = 2400
}) {
  const safeDiscount = Math.min(Math.max(Number(discountPct) || 0, 0), 50);
  const orders = Math.max(Number(monthlyComboOrders) || 0, 0);
  const aovBase = Math.max(Number(baselineAov) || 0, 1);
  const totalOrders = Math.max(Number(baselineMonthlyOrders) || 1, orders);

  const combinedStandalonePrice = round2(beverage.sellingPrice + food.sellingPrice);
  const discountAmount = round2((combinedStandalonePrice * safeDiscount) / 100);
  const bundlePrice = round2(combinedStandalonePrice - discountAmount);
  const bundleCost = round2(beverage.recipeCost + food.recipeCost);
  const bundleCm = round2(bundlePrice - bundleCost);
  const bundleMarginPct = bundlePrice > 0 ? round2((bundleCm / bundlePrice) * 100) : 0;

  const standaloneCombinedCm = round2(beverage.contributionMargin + food.contributionMargin);
  const standaloneMarginPct =
    combinedStandalonePrice > 0 ? round2((standaloneCombinedCm / combinedStandalonePrice) * 100) : 0;

  // Compare against a typical solo beverage-only order (the customer upgrades to a combo)
  const soloOrderValue = beverage.sellingPrice;
  const soloOrderCm = beverage.contributionMargin;

  const incrementalAovPerConvertedOrder = round2(bundlePrice - soloOrderValue);
  const incrementalProfitPerConvertedOrder = round2(bundleCm - soloOrderCm);

  // Projected cafe-wide AOV when `orders` solo beverage orders convert into combo orders
  const baselineRevenue = totalOrders * aovBase;
  const projectedRevenue = baselineRevenue + orders * incrementalAovPerConvertedOrder;
  const projectedAov = round2(projectedRevenue / totalOrders);
  const aovLiftRs = round2(projectedAov - aovBase);
  const aovLiftPct = round2((aovLiftRs / aovBase) * 100);

  const monthlyIncrementalRevenue = round2(orders * incrementalAovPerConvertedOrder);
  const monthlyIncrementalProfit = round2(orders * incrementalProfitPerConvertedOrder);

  // Break-even discount: discount at which bundle CM equals beverage solo CM
  const maxProfitableBundlePrice = bundleCost + soloOrderCm;
  const breakEvenDiscountPct =
    combinedStandalonePrice > 0
      ? round2(Math.max(0, ((combinedStandalonePrice - maxProfitableBundlePrice) / combinedStandalonePrice) * 100))
      : 0;

  let verdict = 'Accretive';
  if (bundleCm <= 0) {
    verdict = 'Loss-making';
  } else if (incrementalProfitPerConvertedOrder <= 0) {
    verdict = 'Margin-dilutive';
  } else if (bundleMarginPct >= 62) {
    verdict = 'Strong lift';
  }

  return {
    beverage: {
      id: beverage.id,
      name: beverage.name,
      sellingPrice: beverage.sellingPrice,
      recipeCost: beverage.recipeCost,
      contributionMargin: beverage.contributionMargin,
      marginPct: beverage.marginPct
    },
    food: {
      id: food.id,
      name: food.name,
      sellingPrice: food.sellingPrice,
      recipeCost: food.recipeCost,
      contributionMargin: food.contributionMargin,
      marginPct: food.marginPct
    },
    discountPct: safeDiscount,
    discountAmount,
    combinedStandalonePrice,
    bundlePrice,
    bundleCost,
    bundleCm,
    bundleMarginPct,
    standaloneMarginPct,
    incrementalAovPerConvertedOrder,
    incrementalProfitPerConvertedOrder,
    baselineAov: round2(aovBase),
    projectedAov,
    aovLiftRs,
    aovLiftPct,
    monthlyComboOrders: orders,
    monthlyIncrementalRevenue,
    monthlyIncrementalProfit,
    breakEvenDiscountPct,
    verdict
  };
}
