// What the pages share: making elements, writing numbers and days, and the names of the verdicts.
import { DEARER, LOWEST, PERMANENT, REPEATS, SAME, home, shops } from './data.js';
import { ICONS, address, small } from './pictures.js';

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
/** A tile with the icon of the category, and the product's picture once it is loaded. */
export function picture(id, code, category, large) {
  const tile = h('span', { class: 'pic', 'aria-hidden': 'true' }, ICONS[category] || '🛒');
  const add = (src, then) => {
    const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onload: () => { tile.replaceChildren(img); tile.classList.add('seen'); then?.(); }, onerror: () => { img.remove(); then?.(); } });
    tile.append(img);
  };
  if (code) add(small(id, code), large && (() => add(address(id, code, 400)))); // the large one takes longer, so the small one is shown first
  return tile;
}
export const cents = new Intl.NumberFormat('sr-Latn-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), whole = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 0 });
export const money = v => (Number.isInteger(v) ? whole : cents).format(v);
export const off = (now, before) => Math.round((1 - now / before) * 100);
/** "−24%", or "+5%" when it went up. */
export const percent = p => (Math.round(p) === 0 ? '0%' : `${p > 0 ? '−' : '+'}${whole.format(Math.abs(p))}%`);
export const dateOf = offset => new Date(Date.parse(home.epoch + 'T12:00') + offset * 864e5);
export const day = (offset, year) => { const d = dateOf(offset); return `${d.getDate()}.${d.getMonth() + 1}.${year ? d.getFullYear() + '.' : ''}`; };
export function plural(n, one, few, many) {
  const d = n % 10, t = n % 100;
  return `${whole.format(n)} ${d === 1 && t !== 11 ? one : d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many}`;
}

export const VERDICT = [
  { cls: 'good', short: 'Stvarno jeftinije' },
  { cls: 'fair', short: 'Jeftinije, ali se ponavlja' },
  { cls: 'bad', short: 'Ista cena kao obično' },
  { cls: 'bad', short: 'Obično je jeftinije' },
  { cls: 'none', short: 'Stalno sniženo' },
  { cls: 'none', short: 'Još ne znamo' },
];
/** The verdict in a sentence, with the numbers it stands on. */
export function explain(verdict, usual, seen, onSale, start, end) {
  const often = onSale === seen ? `Na akciji je bilo na svakoj od ${plural(seen, 'prethodne provere', 'prethodne provere', 'prethodnih provera')}.` : onSale ? `Na akciji je bilo na ${onSale} od ${plural(seen, 'provere', 'provere', 'provera')}.` : '';
  switch (verdict) {
    case LOWEST: return `Obično košta ${money(usual)}. Ovako jeftino nije bilo ni na jednoj proveri od ${day(home.first)}`;
    case REPEATS: return `Obično košta ${money(usual)}, ali je i ranije koštalo ovoliko ili manje. ${often}`;
    case SAME: return `Obično košta ${money(usual)}. ${often || 'Precrtana cena nije ona po kojoj se prodavalo.'}`;
    case DEARER: return `Obično košta ${money(usual)}, manje nego sada na akciji. ${often}`;
    case PERMANENT: return `Sniženje traje od ${start == null ? 'ranije' : day(start, true)} ${end == null ? 'i nema datum završetka' : `do ${day(end, true)}`}, pa je ovo redovna cena.`;
    default: return 'Nema dovoljno ranijih cena da bismo uporedili.';
  }
}

/** What the same products cost in each shop, the cheapest first; the difference is counted from the row `from`. */
export function ranking(rows, lines, from) {
  const sum = r => r.found + r.guess, max = Math.max(...rows.map(sum));
  return h('ul', { class: 'totals' }, rows.map(r => {
    const more = Math.round(sum(r) - sum(from));
    return h('li', { class: r === rows[0] ? 'best' : '' },
      h('span', { class: 'name' }, shops[r.shop].name, r.paid && h('small', {}, 'tvoj račun')),
      h('span', { class: 'bar', style: `--w:${sum(r) / max * 100}%` }),
      h('span', { class: 'price' }, h('b', {}, money(Math.round(sum(r)))), h('small', {}, r === from ? 'din' : `${more < 0 ? '−' : '+'}${money(Math.abs(more))}`)),
      r.missing.length ? h('small', { class: 'missing' }, `Nismo našli: ${r.missing.map(i => lines[i].name).join(', ')}. Računato po uobičajenoj ceni.`) : null);
  }));
}

/** Shows the current page again, after something it depends on has changed. */
export const redraw = () => dispatchEvent(new Event('redraw'));
