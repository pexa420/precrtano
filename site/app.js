import { CATEGORIES, DEARER, LOWEST, NEW, PERMANENT, REPEATS, SAME, basket, home, load, mine, openSearch, paid, past, product, search, shops, today } from './data.js';
import { bestPair, middle, totals } from './basket.js';

const main = document.getElementById('sadrzaj'), $ = id => document.getElementById(id);

/* ---------- small helpers ---------- */

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
const cents = new Intl.NumberFormat('sr-Latn-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), whole = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 0 });
const money = v => (Number.isInteger(v) ? whole : cents).format(v);
const off = (now, before) => Math.round((1 - now / before) * 100);
/** "−24%", or "+5%" when it went up. */
const percent = p => (Math.round(p) === 0 ? '0%' : `${p > 0 ? '−' : '+'}${whole.format(Math.abs(p))}%`);
const dateOf = offset => new Date(Date.parse(home.epoch + 'T12:00') + offset * 864e5);
const day = (offset, year) => { const d = dateOf(offset); return `${d.getDate()}.${d.getMonth() + 1}.${year ? d.getFullYear() + '.' : ''}`; };
function plural(n, one, few, many) {
  const d = n % 10, t = n % 100;
  return `${whole.format(n)} ${d === 1 && t !== 11 ? one : d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many}`;
}

const VERDICT = [
  { cls: 'good', short: 'Stvarno jeftinije' },
  { cls: 'fair', short: 'Jeftinije, ali se ponavlja' },
  { cls: 'bad', short: 'Ista cena kao obično' },
  { cls: 'bad', short: 'Obično je jeftinije' },
  { cls: 'none', short: 'Stalno sniženo' },
  { cls: 'none', short: 'Još ne znamo' },
];
/** The verdict in a sentence, with the numbers it stands on. */
function explain(verdict, usual, seen, onSale, start, end) {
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

/** The shelf label: what the store writes, and under it what we found. */
function label([s, id, name, , regular, sale, , end, verdict, usual], big) {
  const real = usual ? off(sale, usual) : null;
  return h('a', { class: 'label' + (big ? ' big' : ''), href: `#/p/${id}/${s}` },
    h('span', { class: 'yellow' },
      h('span', { class: 'what' }, name),
      h('span', { class: 'was' }, h('s', {}, money(regular)), h('span', { class: 'claim' }, 'piše ', h('b', {}, percent(off(sale, regular))))),
      h('span', { class: 'now' }, money(sale), h('small', {}, ' din')),
      h('span', { class: 'where' }, shops[s].name, end == null ? '' : ` · do ${day(end)}`)),
    h('span', { class: 'truth ' + VERDICT[verdict].cls }, real == null ? VERDICT[verdict].short : [h('span', {}, 'stvarno'), h('b', {}, percent(real)), h('span', { class: 'usual' }, `obično ${money(usual)}`)]));
}

function openShops() {
  const groups = [['Veliki lanci', s => !s.place && s.products > 1000 && shops.indexOf(s) < 20], ['Ostali i lokalni lanci', s => !(!s.place && s.products > 1000 && shops.indexOf(s) < 20)]];
  $('shop-list').replaceChildren(...groups.map(([title, belongs]) => h('fieldset', {}, h('legend', {}, title), shops.filter(belongs).map(s =>
    h('label', {}, h('input', { type: 'checkbox', checked: mine.names.includes(s.name), value: s.name }), h('span', {}, s.name, s.place && h('small', {}, s.place)))))));
  $('shops').showModal();
}
$('open-shops').addEventListener('click', openShops);
$('shops').addEventListener('click', e => { if (e.target === $('shops')) $('shops').close(); });
$('shops').addEventListener('close', () => {
  const names = [...$('shop-list').querySelectorAll('input:checked')].map(i => i.value);
  if (names.length && names.join() !== mine.names.join()) { mine.set(names); show(); }
});

/* ---------- first page ---------- */

/** What stores write against what we found, for every store: two dots on one line. */
function comparison(list) {
  const max = Math.max(...list.map(s => s.says)) * 1.05;
  return h('ul', { class: 'compare' }, list.map(s => h('li', {}, h('a', { href: `#/akcije?gde=${shops.indexOf(s)}` },
    h('span', { class: 'name' }, s.name),
    h('span', { class: 'track', style: `--says:${s.says / max * 100}%;--is:${Math.max(0, s.is) / max * 100}%` }, h('i', { class: 'gap' }), h('i', { class: 'is' }), h('i', { class: 'says' })),
    h('span', { class: 'nums' }, h('s', {}, percent(s.says)), h('b', {}, percent(s.is)))))));
}

function pageHome() {
  const judged = home.verdicts.slice(0, 4).reduce((a, b) => a + b), empty = home.verdicts[SAME] + home.verdicts[DEARER];
  const compared = shops.filter(s => s.says).sort((a, b) => (b.says - b.is) - (a.says - a.is));
  let all = false;
  const chart = h('div'), more = h('button', { type: 'button', class: 'more', onclick: () => { all = !all; fill(); } });
  function fill() {
    const list = all ? compared : compared.filter(s => mine.has(shops.indexOf(s)));
    chart.replaceChildren(comparison(list.length ? list : compared.slice(0, 10)));
    more.textContent = all ? 'Samo moje prodavnice' : `Svih ${compared.length} prodavnica`;
  }
  fill();
  return [
    h('section', { class: 'hero' },
      h('div', {},
        h('h1', {}, 'Na akcijama ', h('span', {}, 'piše ', h('span', { class: 'struck' }, percent(home.says)), '. '), h('span', {}, 'Stvarno je ', h('span', { class: 'real' }, percent(home.is)), '.')),
        h('p', {}, `To je prosek za ${plural(home.sales, 'današnju akciju', 'današnje akcije', 'današnjih akcija')}. Akcijsku cenu ne poredimo sa precrtanom, nego sa onom koju je ista prodavnica naplaćivala prethodnih meseci.`),
        h('p', { class: 'big-fact' }, h('b', {}, `Svaka ${Math.round(judged / empty)}.`), ' akcija uopšte nije jeftinija nego obično.')),
      home.fake[0] && h('div', { class: 'example' }, label(home.fake[0], true), h('p', {}, explain(...home.fake[0].slice(8, 12)), ` U drugim lancima ga ima već od ${money(home.fake[0][13])}.`))),
    h('section', {}, h('h2', {}, 'Koliko vredi akcija u kojoj prodavnici'),
      h('p', { class: 'legend' }, h('i', { class: 'says' }), 'prosečan popust koji piše', h('i', { class: 'is' }), 'stvarna ušteda prema uobičajenoj ceni'), chart, more),
    h('section', {}, h('h2', {}, 'Danas stvarno jeftinije'), h('p', {}, 'Poznati proizvodi po ceni koju nisu imali ni na jednoj proveri od septembra.'), h('div', { class: 'labels' }, home.good.map(r => label(r)))),
    h('section', {}, h('h2', {}, 'Precrtano, a ista cena'), h('p', {}, 'Veliki popust na papiru, a cena ista kao i prethodnih meseci.'), h('div', { class: 'labels' }, home.fake.slice(1).map(r => label(r)))),
  ];
}

/* ---------- all sales ---------- */

async function pageSales(query) {
  const state = { shop: query.get('gde') ?? '', kind: query.get('vrsta') ?? '', category: query.get('kategorija') ?? '', count: 60 };
  const wanted = state.shop === '' ? mine.list : [+state.shop];
  const rows = (await Promise.all(wanted.map(async s => (await load(`a/${s}.json`)).map(r => [s, ...r])))).flat();
  const KINDS = [['', 'Sve'], ['prave', 'Stvarno jeftinije'], ['ponavljaju', 'Ponavljaju se'], ['iste', 'Nisu jeftinije']];
  const kinds = { prave: [LOWEST], ponavljaju: [REPEATS], iste: [SAME, DEARER] };
  const seen = new Set();
  const fits = (r, kind) => (!kinds[kind] || kinds[kind].includes(r[8])) && (!state.category || r[3] === +state.category);
  const real = r => (r[9] ? off(r[5], r[9]) : -200);
  // One row for a product that several branches of the same chain sell at the same price.
  const list = rows.filter(r => fits(r, state.kind)).sort((a, b) => (state.kind === 'iste' ? off(b[5], b[4]) - off(a[5], a[4]) : real(b) - real(a)) || b[12] - a[12])
    .filter(r => { const key = [shops[r[0]].chain, r[1], r[5]].join(); return !seen.has(key) && seen.add(key); });
  const go = change => { const next = new URLSearchParams(Object.entries({ gde: state.shop, vrsta: state.kind, kategorija: state.category, ...change }).filter(([, v]) => v !== '')); location.hash = `#/akcije?${next}`; };
  const select = (name, value, options) => h('select', { 'aria-label': name, onchange: e => go({ [name === 'Prodavnica' ? 'gde' : 'kategorija']: e.target.value }) }, options.map(([v, t]) => h('option', { value: v, selected: String(v) === value }, t)));
  const box = h('ul', { class: 'rows' }), more = h('button', { type: 'button', class: 'more', onclick: () => { state.count += 60; fill(); } }, 'Prikaži još');
  function fill() { box.replaceChildren(...list.slice(0, state.count).map(saleRow)); more.hidden = list.length <= state.count; }
  fill();
  return [
    h('h1', {}, state.shop === '' ? 'Akcije u tvojim prodavnicama' : `Akcije: ${shops[+state.shop].name}`),
    h('div', { class: 'filters' },
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Vrsta akcije' }, KINDS.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === state.kind), onclick: () => go({ vrsta: v }) }, t))),
      select('Prodavnica', state.shop, [['', 'Moje prodavnice'], ...shops.map((s, i) => [i, s.name]).filter(([i]) => shops[i].sales)]),
      select('Kategorija', state.category, [['', 'Sve kategorije'], ...CATEGORIES.map((c, i) => [i, c]).slice(1)])),
    h('p', { class: 'count' }, plural(list.length, 'proizvod', 'proizvoda', 'proizvoda')),
    list.length ? box : h('p', { class: 'empty' }, 'Ovde trenutno nema takvih akcija. Promeni prodavnicu ili kategoriju.'), more,
  ];
}
function saleRow([s, id, name, , regular, sale, , end, verdict, usual]) {
  const v = VERDICT[verdict];
  return h('li', {}, h('a', { href: `#/p/${id}/${s}` },
    h('span', { class: 'what' }, name, h('small', {}, shops[s].name, end == null ? '' : ` · do ${day(end)}`)),
    h('span', { class: 'price' }, h('s', {}, money(regular)), h('b', {}, money(sale))),
    h('span', { class: 'mark ' + v.cls }, usual ? h('b', {}, percent(off(sale, usual))) : null, h('small', {}, v.short))));
}

/* ---------- one product ---------- */

const SVG = 'http://www.w3.org/2000/svg';
function draw(tag, props, ...kids) { const el = document.createElementNS(SVG, tag); for (const k in props) el.setAttribute(k, props[k]); el.append(...kids); return el; }

/** Price through time in one shop, over the faint lines of the others. */
function chart(p, chosen) {
  const W = Math.max(300, Math.min(760, main.clientWidth - 8)), H = 230, L = 52, R = 12, T = 14, B = 28, from = home.first, to = home.today;
  const lines = Object.entries(p.s).filter(([s, i]) => !i.x && (mine.has(+s) || +s === chosen)).map(([s, i]) => [+s, past(i, shops[s])]);
  const prices = lines.flatMap(([, l]) => l.map(x => x[1])).filter(Boolean), now = p.s[chosen].h.at(-1);
  if (now[2]) prices.push(now[1]);
  const span = Math.max(...prices) - Math.min(...prices) || Math.max(...prices) * .2, low = Math.max(0, Math.min(...prices) - span * .15), high = Math.max(...prices) + span * .12;
  const x = d => L + (d - from) / (to - from) * (W - L - R), y = v => T + (high - v) / (high - low) * (H - T - B);
  const path = l => { let d = '', open = false; l.forEach(([t, v]) => { if (!v) { open = false; return; } d += open ? `H${x(t).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(t).toFixed(1)} ${y(v).toFixed(1)}`; open = true; }); return d; };
  const svg = draw('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Cena u prodavnici ${shops[chosen].name}: ` + past(p.s[chosen], shops[chosen]).filter(q => q[1]).map(([t, v]) => `${day(t)} ${money(v)}`).join(', ') });
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 50000], step = steps.find(s => (high - low) / s <= 4.5) ?? 1e5;
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) svg.append(draw('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), draw('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, whole.format(v)));
  for (let m = dateOf(from); m <= dateOf(to); m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12)) {
    const t = Math.round((m - dateOf(0)) / 864e5);
    if (x(t) < W - R - 24) svg.append(draw('text', { x: x(t), y: H - 8 }, m.toLocaleDateString('sr-Latn-RS', { month: 'short' })));
  }
  for (const [s, l] of lines) if (s !== chosen) svg.append(draw('path', { d: l.map(([t, v], i) => (v && l[i + 1] ? `M${x(t).toFixed(1)} ${y(v).toFixed(1)}H${x(l[i + 1][0]).toFixed(1)}` : '')).join(''), class: 'other' }));
  if (now[2] && paid(now, to) === now[2]) svg.append(draw('line', { x1: L, x2: W - R, y1: y(now[1]), y2: y(now[1]), class: 'crossed' }), draw('text', { x: L + 6, y: y(now[1]) - 6, class: 'crossed' }, `precrtano ${money(now[1])}`));
  const own = past(p.s[chosen], shops[chosen]);
  svg.append(draw('path', { d: path(own), class: 'own' }), ...own.filter(q => q[1]).map(([t, v]) => draw('circle', { cx: x(t), cy: y(v), r: 4.5, class: 'own' }, draw('title', {}, `${day(t)} ${money(v)} din`))));
  return svg;
}

async function pageProduct(id, shop) {
  const p = await product(id);
  if (!p) return [h('h1', {}, 'Tog proizvoda više nema'), h('p', {}, 'Nijedna prodavnica ga trenutno nema u cenovniku. Probaj pretragu iznad.')];
  const sold = Object.entries(p.s).map(([s, info]) => ({ s: +s, info, price: today(info) })).sort((a, b) => !!a.info.x - !!b.info.x || a.price - b.price);
  let chosen = sold.find(x => x.s === shop)?.s ?? sold.find(x => mine.has(x.s))?.s ?? sold[0].s;
  const fair = sold.filter(o => !o.info.x), cheap = fair[0], dear = fair.at(-1);
  const top = h('div', { class: 'product' });
  const list = h('ul', { class: 'offers' });
  function fill() {
    const info = p.s[chosen], now = info.h.at(-1), price = today(info), v = info.v;
    top.replaceChildren(
      h('div', {},
        h('div', { class: 'label big still' }, h('span', { class: 'yellow' + (v ? '' : ' white') },
          h('span', { class: 'was' }, v ? [h('s', {}, money(now[1])), h('span', { class: 'claim' }, 'piše ', h('b', {}, percent(off(now[2], now[1]))))] : 'redovna cena'),
          h('span', { class: 'now' }, money(price), h('small', {}, ' din')),
          h('span', { class: 'where' }, shops[chosen].name, v && now[4] != null ? ` · do ${day(now[4])}` : '', p.a ? ` · ${money(Math.round(price / p.a[0]))} din za 1 ${p.a[1]}` : '')),
          v && h('span', { class: 'truth ' + VERDICT[v[0]].cls }, v[1] ? [h('span', {}, 'stvarno'), h('b', {}, percent(off(now[2], v[1])))] : VERDICT[v[0]].short)),
        v && h('p', { class: 'why' }, h('b', { class: VERDICT[v[0]].cls }, VERDICT[v[0]].short + '. '), explain(...v, now[3], now[4]), chosen === cheap.s && fair.length > 2 && v[0] !== LOWEST ? ` Ipak, ovo je najniža cena od ${plural(fair.length, 'prodavnice', 'prodavnice', 'prodavnica')}.` : ''),
        info.x && h('p', { class: 'why' }, 'Ova cena se previše razlikuje od ostalih. Pod istim barkodom je verovatno drugo pakovanje, pa je ne računamo.')),
      h('figure', {}, h('figcaption', {}, 'Koliko se plaćalo od septembra: ', h('b', {}, shops[chosen].name), ', sivo su ostale tvoje prodavnice'), chart(p, chosen)));
    // Branches of one chain with the same price share a row.
    const rows = new Map();
    for (const o of sold) { const key = `${shops[o.s].chain} ${o.price} ${o.info.h.at(-1)[1]}`; if (rows.has(key)) rows.get(key).push(o); else rows.set(key, [o]); }
    list.replaceChildren(...[...rows.values()].map(group => {
      const { info, price } = group[0], last = info.h.at(-1), sale = info.v;
      return h('li', { class: [group.some(o => mine.has(o.s)) ? 'mine' : '', info.x ? 'odd' : '', group.some(o => o.s === chosen) ? 'on' : ''].join(' ') },
        h('button', { type: 'button', 'aria-pressed': String(group.some(o => o.s === chosen)), onclick: () => { chosen = (group.find(o => mine.has(o.s)) ?? group[0]).s; fill(); top.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
          h('span', { class: 'what' }, group.map(o => shops[o.s].name).join(', '), info.x ? h('small', {}, 'verovatno drugo pakovanje') : sale ? h('small', { class: VERDICT[sale[0]].cls }, VERDICT[sale[0]].short) : null),
          h('span', { class: 'price' }, sale ? h('s', {}, money(last[1])) : null, h('b', {}, money(price)))));
    }));
  }
  const add = h('button', { type: 'button', class: 'primary', onclick: () => { basket.add({ id, name: p.n }); add.textContent = 'U korpi je'; } }, basket.find({ id }) ? 'U korpi je, dodaj još jedan' : 'Dodaj u korpu');
  setTimeout(fill); // the chart needs the width of the page, which has to be there first
  return [
    h('h1', { class: 'name' }, p.n), h('p', { class: 'sub' }, CATEGORIES[p.c], add), top,
    h('h2', {}, 'Gde je najjeftinije'),
    fair.length > 1 && dear.price > cheap.price ? h('p', {}, `Od ${money(cheap.price)} do ${money(dear.price)} din, razlika ${percent(off(cheap.price, dear.price)).slice(1)}. Klikni na prodavnicu za njenu istoriju cene.`) : null, list,
  ];
}

/* ---------- basket ---------- */

async function pageBasket() {
  const basics = await load('basics.json');
  const starter = h('button', { type: 'button', class: 'primary', onclick: () => { basics.forEach((b, i) => { if (!basket.find({ basic: i })) basket.items.push({ basic: i, name: b.name, count: 1 }); }); basket.save(); show(); } }, `Ubaci osnovnu korpu (${basics.length} stvari)`);
  if (!basket.items.length) return [h('h1', {}, 'Gde ti je korpa najjeftinija?'), h('p', {}, 'Dodaj proizvode preko pretrage iznad, ili kreni od osnovne korpe: mleko, brašno i ostalo što svi kupuju. U svakoj prodavnici uzimamo najjeftiniji proizvod te vrste.'), starter];
  const lines = (await Promise.all(basket.items.map(async item => {
    if (item.basic != null) { const b = basics[item.basic]; return b && { ...item, name: b.name, middle: b.middle, prices: new Map(Object.entries(b.stores).map(([s, r]) => [+s, r[0]])), what: b.stores }; }
    const p = await product(item.id);
    if (!p) return { ...item, gone: true, middle: 0, prices: new Map() };
    const prices = new Map(Object.entries(p.s).filter(([, i]) => !i.x).map(([s, i]) => [+s, today(i)]));
    return { ...item, middle: middle(prices.values()), prices };
  }))).filter(Boolean);
  const counted = lines.filter(l => !l.gone), result = totals(counted, mine.list), best = result[0], ranked = result.filter(r => r.few === best.few), rest = result.filter(r => !ranked.includes(r)), pair = bestPair(counted, mine.list);
  const change = (item, by) => { const own = basket.find(item); own.count += by; if (own.count < 1) basket.items.splice(basket.items.indexOf(own), 1); basket.save(); show(); };
  const max = Math.max(...ranked.map(r => r.found + r.guess));
  const cheapest = best && best.found + best.guess, saved = pair && Math.round(cheapest - pair.total);
  return [
    h('h1', {}, best ? [`Najjeftinije: ${shops[best.shop].name}, `, h('span', { class: 'nowrap' }, `${money(Math.round(cheapest))} din`)] : 'Nijedna tvoja prodavnica nema ove proizvode'),
    best && h('ul', { class: 'totals' }, ranked.map(r => h('li', { class: r === best ? 'best' : '' },
      h('span', { class: 'name' }, shops[r.shop].name),
      h('span', { class: 'bar', style: `--w:${(r.found + r.guess) / max * 100}%` }),
      h('span', { class: 'price' }, h('b', {}, money(Math.round(r.found + r.guess))), h('small', {}, r === best ? 'din' : `+${money(Math.round(r.found + r.guess - cheapest))}`)),
      r.missing.length ? h('small', { class: 'missing' }, `Nismo našli: ${r.missing.map(i => counted[i].name).join(', ')}. Računato po uobičajenoj ceni.`) : null))),
    rest.length ? h('p', { class: 'count' }, `Imaju premalo iz ove korpe za poređenje: ${rest.map(r => `${shops[r.shop].name} (${counted.length - r.missing.length} od ${counted.length})`).join(', ')}.`) : null,
    saved >= 20 && h('div', { class: 'pair' }, h('b', {}, `U dve prodavnice štediš još ${money(saved)} din`), pair.shops.map(s => h('p', {}, h('b', {}, `${shops[s].name}: `), counted.filter((_, i) => pair.where[i] === s).map(l => l.name).join(', ')))),
    h('h2', {}, 'U korpi'),
    h('ul', { class: 'items' }, lines.map(l => h('li', {},
      h('span', { class: 'what' }, l.gone ? l.name : l.basic != null ? l.name : h('a', { href: `#/p/${l.id}` }, l.name),
        h('small', {}, l.gone ? 'više se ne prodaje' : best && l.what?.[best.shop] ? `${shops[best.shop].name}: ${l.what[best.shop][2]}, ${money(l.what[best.shop][0])}` : best && l.prices.get(best.shop) ? `${shops[best.shop].name}: ${money(l.prices.get(best.shop))}` : `uobičajeno ${money(l.middle)}`)),
      h('span', { class: 'amount' }, h('button', { type: 'button', 'aria-label': `Manje: ${l.name}`, onclick: () => change(l, -1) }, '−'), h('b', {}, String(l.count)), h('button', { type: 'button', 'aria-label': `Više: ${l.name}`, onclick: () => change(l, 1) }, '+'))))),
    h('p', { class: 'actions' }, basket.items.filter(i => i.basic != null).length < basics.length ? starter : null, h('button', { type: 'button', onclick: () => { basket.items.length = 0; basket.save(); show(); } }, 'Isprazni korpu')),
  ];
}

/* ---------- how it is counted ---------- */

function pageHow() {
  return [h('article', {},
    h('h1', {}, 'Kako računamo'),
    h('h2', {}, 'Odakle su cene'), h('p', {}, `Trgovci su dužni da objavljuju cenovnike u istom obliku. Svakog dana čitamo cenovnike za ${plural(shops.length, 'prodavnicu', 'prodavnice', 'prodavnica')}, sa ${plural(home.products, 'proizvodom', 'proizvoda', 'proizvoda')}. U njima su i cene od prvog dana u svakom mesecu, pa istorija postoji od 1. septembra 2026.`),
    h('h2', {}, 'Šta je uobičajena cena'), h('p', {}, 'To je srednja cena koju je ista prodavnica stvarno naplaćivala na proverama u četiri meseca pre početka akcije. Ako je proizvod tada bio na akciji, računa se akcijska cena, jer se toliko plaćalo.'),
    h('h2', {}, 'Šta znače ocene'),
    h('dl', {}, [[LOWEST, 'Cena je bar 3% niža od uobičajene i niža nego na svim proverama do sada.'], [REPEATS, 'Cena je niža od uobičajene, ali je bila ovolika ili manja i ranije.'], [SAME, 'Razlika prema uobičajenoj ceni je manja od 3%, šta god pisalo da je precrtano.'], [DEARER, 'Uobičajena cena je bar 3% niža od akcijske.'], [PERMANENT, 'Sniženje traje duže od pola godine ili nema datum završetka. Zato ga ne računamo u proseke.'], [NEW, 'Imamo manje od dve provere pre početka akcije.']].flatMap(([v, t]) => [h('dt', { class: VERDICT[v].cls }, VERDICT[v].short), h('dd', {}, t)])),
    h('h2', {}, 'Šta ovo ne može da vidi'),
    h('ul', {}, ['Neki lanci mesecima drže u cenovniku rasprodaju po istoj, stvarno niskoj ceni. Prema njihovoj uobičajenoj ceni ušteda je tada 0%, ali proizvod i dalje može da bude najjeftiniji u Srbiji. Zato na strani proizvoda uvek pišu i cene ostalih.', 'Do 24. decembra 2026. imamo po jednu proveru mesečno. Akcija koja je trajala između dve provere nije zabeležena.', 'Cena u jednoj radnji može da se razlikuje od cenovnika, a neke akcije važe samo uz karticu lojalnosti. To u cenovniku ne piše.', 'Isti proizvod prepoznajemo po barkodu. Ako prodavnica pod isti barkod stavi celo pakovanje, cena odskače, pa je označimo i ne računamo.', 'U osnovnoj korpi se poredi najjeftiniji proizvod te vrste u svakoj prodavnici, bez obzira na marku i kvalitet.'].map(t => h('li', {}, t))),
    h('p', {}, 'Ocena ne govori zašto je cena takva, samo kolika je bila.'))];
}

/* ---------- moving between pages ---------- */

let turn = 0;
async function show() {
  const mark = ++turn, [path, query = ''] = location.hash.slice(2).split('?'), [name, ...rest] = path.split('/');
  const pages = { '': pageHome, akcije: () => pageSales(new URLSearchParams(query)), p: () => pageProduct(rest[0], rest[1] == null ? null : +rest[1]), korpa: pageBasket, kako: pageHow };
  try {
    const content = await (pages[name] ?? pageHome)();
    if (mark !== turn) return;
    main.replaceChildren(...content.flat().filter(Boolean));
    document.title = `${main.querySelector('h1')?.textContent ?? 'Precrtano'} | Precrtano`;
    if (!name) document.title = 'Precrtano: da li je akcija stvarno akcija?';
  } catch (e) {
    if (mark !== turn) return;
    console.error(e);
    main.replaceChildren(h('h1', {}, 'Cene nisu učitane'), h('p', {}, 'Proveri internet vezu, pa probaj ponovo.'), h('button', { type: 'button', class: 'primary', onclick: show }, 'Probaj ponovo'));
  }
  for (const a of document.querySelectorAll('.top nav a')) a.toggleAttribute('aria-current', a.getAttribute('href') === `#/${name}`);
}
let before = location.hash.split('?')[0];
addEventListener('hashchange', async () => { const now = location.hash.split('?')[0]; await show(); if (now !== before) { scrollTo(0, 0); main.focus({ preventScroll: true }); } before = now; });
function count() { const n = basket.items.length; $('in-basket').hidden = !n; $('in-basket').textContent = n; }
addEventListener('basket', count);
count();
$('fresh').textContent = `, poslednja provera ${day(home.today, true)}`;
show();

/* ---------- search ---------- */

const q = $('q'), hits = $('hits');
let active = -1;
function close() { hits.hidden = true; active = -1; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); }
let loaded = 0;
function suggest() {
  const text = q.value.trim();
  if (text.length < 2) return close();
  const found = search(text);
  active = -1;
  hits.replaceChildren(...found.map((r, i) => h('li', { role: 'option', id: `hit-${i}`, 'aria-selected': 'false' }, h('a', { href: `#/p/${r.id}`, tabindex: -1 },
    h('span', { class: 'what' }, r.name, h('small', {}, r.chains > 1 ? plural(r.chains, 'lanac', 'lanca', 'lanaca') : CATEGORIES[r.category])), h('span', { class: 'price' }, 'od ', h('b', {}, money(r.price)))))),
    ...(found.length ? [] : [h('li', { class: 'none' }, loaded < 2 ? 'Učitavam proizvode…' : 'Nema takvog proizvoda. Probaj kraće, npr. samo marku.')]));
  hits.hidden = false;
  q.setAttribute('aria-expanded', 'true');
}
q.addEventListener('focus', () => { openSearch(() => { loaded++; if (document.activeElement === q) suggest(); }); suggest(); });
let typing = 0;
q.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(suggest, 90); });
q.addEventListener('keydown', e => {
  const all = [...hits.querySelectorAll('[role=option]')];
  if (e.key === 'Escape') return close();
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || !all.length) return;
  e.preventDefault();
  all[active]?.setAttribute('aria-selected', 'false');
  active = (active + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
  all[active].setAttribute('aria-selected', 'true');
  all[active].scrollIntoView({ block: 'nearest' });
  q.setAttribute('aria-activedescendant', all[active].id);
});
$('search').addEventListener('submit', e => { e.preventDefault(); clearTimeout(typing); if (hits.hidden) suggest(); (hits.querySelectorAll('a')[Math.max(0, active)])?.click(); });
hits.addEventListener('click', e => { if (e.target.closest('a')) { close(); q.value = ''; q.blur(); } });
document.addEventListener('click', e => { if (!e.target.closest('#search')) close(); });
