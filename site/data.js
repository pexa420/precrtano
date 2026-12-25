// Loading and understanding the files made by pipeline/build.py.
import { paid, past } from './receipt.js';
export { paid, past };

const cache = new Map();
export function load(name) {
  if (!cache.has(name)) {
    const got = fetch('d/' + name).then(r => {
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      return name.endsWith('.json') ? r.json() : r.text();
    });
    got.catch(() => cache.delete(name)); // so that it can be tried again
    cache.set(name, got);
  }
  return cache.get(name);
}

export const home = await load('home.json');
export const shops = home.shops;
export const CATEGORIES = ['', 'Mlečni proizvodi i jaja', 'Voda, sokovi, kafa, čaj', 'Voće i povrće', 'Prerađeno voće i povrće', 'Hleb i peciva', 'Mahunarke', 'Smrznuto', 'Meso i prerađevine', 'Riba', 'Grickalice', 'Slatkiši i cerealije', 'Šećer i med', 'Brašno i za kolače', 'Testenina i kore', 'Ulja i masti', 'Sirće', 'Pirinač i žitarice', 'Supe, so i začini', 'Kućna hemija', 'Papir i kuhinja', 'Higijena i kozmetika', 'Hrana za bebe', 'Pelene', 'Alkohol', 'Kućni ljubimci'];
export const LOWEST = 0, REPEATS = 1, SAME = 2, DEARER = 3, PERMANENT = 4, NEW = 5;

/** Same function as in pipeline/build.py. */
function shard(id) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 1000003;
  return h % 1024;
}
export async function product(id) { return (await load(`p/${shard(id)}.json`))[id]; }

export const today = info => paid(info.h.at(-1), home.today);

/* ---------- search ---------- */

const CYRILLIC = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'd', е: 'e', ж: 'z', з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's' };
/** Stores write "đ", "dj" and "d" for the same letter, and mostly skip č, ć, š and ž. */
export function plain(s) {
  return s.toLowerCase().replace(/[а-џ]/g, c => CYRILLIC[c] ?? c).replace(/đ|dj/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
let index = [];
const parts = [];
/** Loads the index: first what many stores sell, then the rest. `ready` is called after each part. */
export function openSearch(ready) {
  if (parts.length) return;
  for (const name of ['search-1.txt', 'search-2.txt']) {
    parts.push(load(name).then(text => {
      const rows = text.split('\n').map(line => { const [id, name, category, price, chains, picture] = line.split('\t'); return { id, name, picture, category: +category, price: +price, chains: +chains, key: ' ' + plain(name) }; });
      index = name === 'search-1.txt' ? rows.concat(index) : index.concat(rows);
      ready();
    }).catch(() => { parts.length = 0; }));
  }
}
export function search(text, limit = 40) {
  const words = plain(text).replace(/(\d),(\d)/g, '$1.$2').split(/\s+/).filter(Boolean), found = [];
  if (!words.length) return found;
  const code = /^\d{8,13}$/.test(words[0]) ? words[0].replace(/^0+/, '') : '';
  for (const row of index) {
    if (code ? row.id !== code : !words.every(w => row.key.includes(w))) continue;
    // A word that starts with what was typed counts more than one that contains it; so do products sold by many stores.
    const starts = words.filter(w => row.key.includes(' ' + w)).length;
    found.push([starts * 40 + Math.min(row.chains, 30) + (row.key.startsWith(' ' + words[0]) ? 12 : 0) - row.name.length / 20, row]);
  }
  return found.sort((a, b) => b[0] - a[0]).slice(0, limit).map(f => f[1]);
}

/* ---------- what the visitor chose, kept in the browser ---------- */

function kept(key, start) {
  try { return JSON.parse(localStorage.getItem('precrtano.' + key)) ?? start; } catch { return start; }
}
/** A full or forbidden storage must not stop the page: the visitor still sees the result, it is just not remembered. */
function store(key, value) {
  try { localStorage.setItem('precrtano.' + key, JSON.stringify(value)); } catch (e) { console.warn(e); }
}
const BIG = ['Maxi', 'Mega Maxi', 'IDEA', 'Roda', 'Mercator', 'Lidl', 'Univerexport M', 'Aroma', 'Aman', 'Super Vero', 'PerSu', 'Gomex', 'dm'];
export const mine = {
  names: kept('prodavnice', BIG),
  get list() { return shops.map((s, i) => i).filter(i => this.names.includes(shops[i].name)); },
  has(i) { return this.names.includes(shops[i].name); },
  set(names) { this.names = names; store('prodavnice', names); },
};
/** Basket: [{id | basic, count}] */
export const basket = {
  items: kept('korpa', []),
  save() { store('korpa', this.items); dispatchEvent(new Event('basket')); },
  add(item) { const same = this.find(item); if (same) same.count++; else this.items.push({ ...item, count: 1 }); this.save(); },
  find(item) { return this.items.find(x => x.id === item.id && x.basic === item.basic); },
};
/** Receipts the visitor has checked, the newest first: what the server read, and `shop` when the visitor corrected it. */
export const bills = {
  items: kept('racuni', []),
  key: bill => String(Date.parse(bill.time)),
  find(key) { return this.items.find(b => this.key(b) === key); },
  add(bill) { this.items = [bill, ...this.items.filter(b => this.key(b) !== this.key(bill))].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)); this.save(); },
  remove(bill) { this.items = this.items.filter(b => b !== bill); this.save(); },
  save() { store('racuni', this.items); },
};
/** Which product the visitor said a name on a receipt stands for: {"lidl CAJNA KOBASICA KOM 0227727": id}. */
export const chosen = {
  all: kept('izbor', {}),
  set(name, id) { this.all[name] = id; store('izbor', this.all); },
};
