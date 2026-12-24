// The arithmetic of the basket, without anything about the page, so that it can be tested.

/** `lines`: [{count, middle, prices: Map(shop -> price)}]. What the whole basket costs in each shop, the cheapest first.
 *  What a shop does not sell is counted at the usual price, otherwise the shop with the fewest products would always win.
 *  `few`: more than a third is missing, so the total says little; those shops come last. */
export function totals(lines, shops) {
  return shops.map(shop => {
    let found = 0, guess = 0;
    const missing = [];
    lines.forEach((l, i) => {
      const price = l.prices.get(shop);
      if (price) found += price * l.count; else { guess += l.middle * l.count; missing.push(i); }
    });
    return { shop, found, guess, missing, few: missing.length > lines.length / 3 };
  }).filter(t => t.missing.length < lines.length).sort((a, b) => a.few - b.few || a.found + a.guess - b.found - b.guess);
}

/** The best two shops when every product is bought where it is cheaper. */
export function bestPair(lines, shops) {
  let best = null;
  for (let a = 0; a < shops.length; a++) {
    for (let b = a + 1; b < shops.length; b++) {
      let total = 0;
      const where = lines.map(l => {
        const x = l.prices.get(shops[a]) ?? Infinity, y = l.prices.get(shops[b]) ?? Infinity, price = Math.min(x, y);
        total += (price === Infinity ? l.middle : price) * l.count;
        return price === Infinity ? null : x <= y ? shops[a] : shops[b];
      });
      if ((!best || total < best.total) && where.includes(shops[a]) && where.includes(shops[b])) best = { total, where, shops: [shops[a], shops[b]] };
    }
  }
  return best;
}
export function middle(values) {
  const v = [...values].sort((a, b) => a - b), m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
