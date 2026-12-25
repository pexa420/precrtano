// Comparing a receipt with the official price lists, without anything about the page, so that it can be tested.
import { middle } from './basket.js';

/** What the customer pays for `row` ([day, regular, sale, start, end]) on a day. */
export function paid([, regular, sale, start, end], day) {
  return sale && (start == null || start <= day) && (end == null || day <= end) ? sale : regular;
}
/** [[day, price]] for every day on which the store was checked; price 0 when it did not sell the product. */
export function past(info, shop) {
  let i = 0, row = null;
  return shop.days.map(day => {
    while (i < info.h.length && info.h[i][0] <= day) row = info.h[i++];
    return [day, row ? paid(row, day) : 0];
  });
}

/** The usual price before a day, 0 when too little is known. The same rule as in pipeline/verdict.py: the median of one check per week. */
export function usual(info, shop, before) {
  const weeks = new Map();
  for (const [day, price] of past(info, shop)) if (price && day < before && day >= before - 120) weeks.set(Math.floor((day + 3) / 7), price);
  return weeks.size < 2 ? 0 : Math.round(middle(weeks.values()) * 100) / 100;
}

/** What the price list says for a day: {exact, days, prices, row}, or null when it says nothing.
 *  When the store was not checked on that day, the checks before and after it are used, so there can be two prices. */
export function listed(info, shop, day) {
  if (day < shop.days[0]) return null;
  const days = [...new Set([shop.days.findLast(d => d <= day), shop.days.find(d => d >= day)])].filter(d => d != null);
  let rows = days.map(d => info.h.findLast(r => r[0] <= d)).filter(r => r?.[1]);
  if (!rows.length) return null;
  const promised = rows.filter(r => r[2] && r[4] != null && paid(r, day) === r[2]); // a sale with an end date that covers the day
  if (promised.length) rows = promised;
  return { exact: days[0] === day, days, prices: [...new Set(rows.map(r => paid(r, day)))], row: rows[0] };
}

/** One line of the receipt against the list.
 *  state: same | less | more | between (two checks) | unknown;  sale: {says, usual, real} when it was cheaper than the regular price. */
export function compare(charged, info, shop, day) {
  const list = listed(info, shop, day);
  if (!list) return { state: 'unknown' };
  const low = Math.min(...list.prices), high = Math.max(...list.prices);
  const state = list.prices.some(p => Math.abs(p - charged) < .015) ? 'same' : charged > high ? 'more' : charged < low ? 'less' : 'between';
  const [, regular, , start] = list.row, found = { state, list, by: state === 'more' ? charged - high : state === 'less' ? low - charged : 0 };
  if (charged < regular * .99) {
    const before = usual(info, shop, paid(list.row, day) === regular ? day : start ?? day);
    found.sale = { says: 1 - charged / regular, usual: before, real: before ? 1 - charged / before : null };
  }
  return found;
}

/** What stays of a name when it is compared with a price list. The same function is in pipeline/names.py. */
export function key(name) {
  return name.toUpperCase().replaceAll('Đ', 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
}
/** The name without what tills add to it: the unit at the end ("[KOM]", "/KG") and Lidl's own number after it. */
function clean(name) {
  return name.replace(/\/\d{5,8}\s*$/, '').replace(/[\s/([]+(KOM|KO|KG|FL)[)\]]*\s*$/i, '');
}
/** Some tills print their own number before the name: "50995 SAVA HLEB", "[526061] UBRUS". */
const unnumbered = name => name.replace(/^\s*\[?\d{4,6}\]?\s+/, '');
/** Under which ids a product with a barcode can be in our data. */
export function byCode(item, chain) {
  const code = (item.gtin || item.name.match(/\bEAN:?\s*(\d{8,13})/)?.[1] || '').replace(/^0+/, '');
  return /^2\d{7}$/.test(code) ? [code, `${chain}-${code.slice(0, -1)}`] : code ? [code] : []; // scales add a check digit to the store's own code
}
/** The ids of the products with this name. Tills cut long names, so the beginning is enough when only one name starts that way.
 *  `names`: {name: "id" or "id id" when a store uses one name for more products}. */
export function byName(name, names) {
  for (const wanted of new Set([key(clean(name)), key(clean(unnumbered(name)))])) {
    if (Object.hasOwn(names, wanted)) return names[wanted].split(' ');
    const longer = wanted.length < 12 ? [] : Object.keys(names).filter(n => n.startsWith(wanted));
    if (longer.length === 1) return names[longer[0]].split(' ');
  }
  return [];
}
/** The products a shortened name could mean, the likeliest first. Only offered to the visitor, never used without asking. */
export function likely(name, names, count = 6) {
  const words = key(clean(unnumbered(name))).split(' ').filter(Boolean), found = [];
  if (!words.length) return [];
  for (const other of Object.keys(names)) {
    const parts = other.split(' ');
    let points = 0, word = false; // sizes alone say nothing: "90/1" is on stickers and on milk
    for (const w of words) {
      const point = parts.includes(w) ? 1 : parts.some(p => p.startsWith(w) || p.length > 2 && w.startsWith(p)) ? .9 : 0;
      points += point;
      word ||= point && /^[A-Z]{3}/.test(w);
    }
    if (word && points >= words.length * .45) found.push([points / words.length - other.length / 1000, names[other].split(' ')]);
  }
  return [...new Set(found.sort((a, b) => b[0] - a[0]).flatMap(f => f[1]))].slice(0, count);
}

/** Which of the chain's shops the receipt is from: the longest name that is written on it ("1108934-Roda Megamarket 345"). */
export function branch(place, shops) {
  const words = s => ` ${key(s).replace(/ AND /g, ' ')} `;
  return shops.filter(s => words(place).includes(words(s.name))).sort((a, b) => b.name.length - a.name.length)[0] ?? shops[0];
}
/** The day of the receipt in Serbia, counted like in the price lists. */
export function dayOf(time, epoch) {
  return Math.round((Date.parse(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade' }).format(new Date(time))) - Date.parse(epoch)) / 864e5);
}
