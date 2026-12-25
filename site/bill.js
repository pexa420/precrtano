// Receipts: scanning one, one receipt against the price lists, and what all of them say together.
import { LOWEST, REPEATS, bills, chosen, home, load, mine, product, shops, today } from './data.js';
import { middle, totals } from './basket.js';
import { branch, byCode, byName, compare, dayOf, key, likely, listed } from './receipt.js';
import { readCode, watch } from './scan.js';
import { VERDICT, dateOf, day, h, money, off, percent, picture, plural, ranking, redraw, whole } from './ui.js';

// Made up, so that the page can be tried without a receipt. The prices are Maxi's of that day, except one that is raised on purpose.
const SAMPLE = {
  tax: '103482850', store: 'Maxi', place: 'Maxi', time: '2026-12-24T16:20:00Z', sale: true,
  items: [['8600043039801', 'Plazma keks Bambi 800g', 1, 704.99], ['8600037002262', 'Remix breskva 1,5l', 2, 164.99], ['8601500112419', 'Kravica pavlaka 20% 400g', 2, 188.99], ['8600114005841', 'Napolitanke Jaffa 187g', 1, 99.99], ['8600005000023', 'Kecap Polimark ljuti 500g', 1, 169.99], ['8600939313701', 'Najlepse zelje 200g', 1, 384.99], ['8601500119630', 'Jogurt Balans+ 1,5kg', 1, 239.99]]
    .map(([gtin, name, quantity, price]) => ({ gtin, name, quantity, price, total: price * quantity })),
};
const cents = v => Math.round(v * 100) / 100;
const amount = new Intl.NumberFormat('sr-Latn-RS');
const READER = document.querySelector('meta[name=reader]').content;

async function fetchBill(text) {
  let answer;
  try { answer = await fetch(READER, { method: 'POST', body: text }); } catch { throw new Error('Nema veze sa serverom. Proveri internet, pa probaj ponovo.'); }
  if (answer.status === 400) throw new Error('Ovo nije QR kod fiskalnog računa. Slikaj veliki kvadratni kod sa dna računa.');
  if (answer.status === 502) throw new Error('Stranica Poreske uprave trenutno ne odgovara. Probaj malo kasnije.');
  if (!answer.ok) throw new Error('Čitanje računa na ovoj adresi nije uključeno. Možeš da probaš primer.');
  const found = await answer.json();
  if (!found.sale) throw new Error('Ovo nije račun za kupovinu, nego povraćaj ili kopija.');
  if (!shops.some(s => s.tax === found.tax)) throw new Error(`Račune prodavnice ${found.store} još ne umemo da proverimo.`);
  return found;
}

/** The receipt with every line looked up: {shop, own (its number), when, old, lines}. */
async function look(bill) {
  const chain = shops.filter(s => s.tax === bill.tax), shop = chain.find(s => s.name === bill.shop) ?? branch(bill.place, chain), own = shops.indexOf(shop);
  const when = dayOf(bill.time, home.epoch), old = when < home.first;
  if (!shop) return { shop: { name: bill.store }, own, when, old, chain, lines: bill.items.map(item => ({ ...item, state: 'missing' })) }; // the store stopped publishing its list
  const names = shop.receipt === 'names' ? await load(`names-${shop.id}.json`) : {};
  const lines = await Promise.all(bill.items.map(async item => {
    const told = `${shop.id} ${key(item.name)}`, codes = byCode(item, shop.id), known = chosen.all[told] ? [chosen.all[told]] : codes;
    const sold = async list => (await Promise.all(list.map(async id => ({ id, p: await product(id) })))).filter(x => x.p?.s[own]);
    let hits = (await sold(known)).slice(0, 1);
    if (!hits.length) hits = await sold(byName(item.name, names));
    // One name for more products is fine only while they cost the same.
    if (new Set(hits.map(x => listed(x.p.s[own], shop, old ? home.today : when)?.prices.join())).size > 1) hits = [];
    if (!hits.length) return { ...item, state: 'missing', told, ask: codes.length ? [] : likely(item.name, names) };
    const [{ id, p }] = hits, info = p.s[own];
    return { ...item, id, p, info, told, guessed: !!chosen.all[told], count: item.quantity, ...compare(item.price, info, shop, when), since: old && 1 - today(info) / item.price };
  }));
  return { shop, own, when, old, chain, lines };
}

/* ---------- scanning, and all receipts ---------- */

export async function pageBills() {
  const says = h('p', { class: 'says', role: 'status' }), eye = h('div', { class: 'eye', hidden: true });
  const tell = (text, bad) => { says.textContent = text; says.classList.toggle('bad', !!bad); };
  /** Gets the text of a code in any way, and opens its receipt. */
  const use = async get => {
    try {
      const text = await get();
      if (text === null) return; // the visitor stopped the camera
      if (!text) throw new Error('Na slici nismo našli QR kod. Slikaj samo kod, izbliza i bez senke.');
      tell('Čitam račun…');
      const bill = await fetchBill(text);
      bills.add({ ...bill, shop: bills.find(bills.key(bill))?.shop });
      if (says.isConnected) location.hash = `#/racun/${bills.key(bill)}`;
    } catch (e) {
      tell(e.name === 'NotAllowedError' ? 'Kamera nije dozvoljena. Dozvoli je u browseru ili izaberi sliku.' : e.name === 'NotFoundError' ? 'Ovaj uređaj nema kameru. Izaberi sliku.' : e instanceof TypeError ? 'Čitač nije učitan. Proveri internet, pa probaj ponovo.' : e.message, true);
    }
  };
  const stop = () => { eye.replaceChildren(); eye.hidden = true; };
  const camera = () => use(async () => {
    if (!navigator.mediaDevices) throw new Error('Kamera ovde nije dostupna. Izaberi sliku.');
    const video = h('video', { muted: true, playsinline: true });
    eye.replaceChildren(video, h('button', { type: 'button', onclick: stop }, 'Zatvori kameru'));
    eye.hidden = false;
    tell('Približi QR kod tako da ispuni kadar.');
    try { return await watch(video); } finally { if (video.isConnected) stop(); else tell(''); }
  });
  const link = h('input', { type: 'url', required: true, placeholder: 'https://suf.purs.gov.rs/v/?vl=…', 'aria-label': 'Link sa računa', autocomplete: 'off' });
  const read = [...new Set(shops.filter(s => s.tax).map(s => s.name.includes(s.chain) ? s.chain : s.name))];
  return [
    h('h1', {}, 'Da li su ti dobro naplatili?'),
    h('p', {}, 'Skeniraj QR kod sa računa. Svaku cenu poredimo sa zvaničnim cenovnikom, proveravamo popuste i računamo koliko bi ista korpa koštala drugde.'),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'primary', onclick: camera }, 'Skeniraj kamerom'),
      h('label', { class: 'button' }, 'Izaberi sliku', h('input', { type: 'file', accept: 'image/*', onchange: e => { const file = e.target.files[0]; e.target.value = ''; if (file) use(() => { tell('Tražim kod…'); return readCode(file); }); } })),
      h('a', { class: 'button', href: '#/racun/primer' }, 'Probaj na primeru')),
    says, eye,
    h('form', { class: 'link', onsubmit: e => { e.preventDefault(); use(async () => link.value); } }, link, h('button', {}, 'Proveri link')),
    h('p', { class: 'count' }, `Prodavnice čije račune čitamo: ${read.join(', ')}. Neke kase jako skraćuju nazive, pa ćemo te pitati koji je to proizvod. Račun čitamo sa stranice Poreske uprave, a čuva se samo u ovom browseru.`),
    ...(bills.items.length ? await together() : []),
  ];
}

/** What the saved receipts say together. */
async function together() {
  // shortcut: looks up only the last 40 receipts, change when somebody has more and misses the older ones
  const seen = await Promise.all(bills.items.slice(0, 40).map(async bill => ({ bill, ...await look(bill) })));
  const month = dateOf(dayOf(bills.items[0].time, home.epoch)), inMonth = seen.filter(({ when }) => { const d = dateOf(when); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear(); });
  const bought = new Map(); // each product once, as bought the last time
  for (const s of seen) for (const l of s.lines) if (l.p) { const had = bought.get(l.id); if (had) had.pieces += l.quantity; else bought.set(l.id, { ...l, own: s.own, when: s.when, pieces: l.quantity }); }
  const lasting = [...bought.values()].filter(l => l.info.h[0][0] === home.first), then = lasting.reduce((sum, l) => sum + l.info.h[0][1] * l.pieces, 0), now = lasting.reduce((sum, l) => sum + l.info.h.at(-1)[1] * l.pieces, 0);
  const over = seen.flatMap(s => s.lines).filter(l => l.state === 'more' && l.list.exact).reduce((sum, l) => sum + l.by * l.quantity, 0);

  const sales = [...bought.values()].flatMap(l => {
    const offers = mine.list.filter(s => { const i = l.p.s[s]; return i?.v && !i.x && (i.v[0] === LOWEST || i.v[0] === REPEATS) && today(i) < l.price * .97; }).sort((a, b) => today(l.p.s[a]) - today(l.p.s[b]));
    return offers.length ? [{ ...l, where: offers[0], price: today(l.p.s[offers[0]]), paid: l.price }] : [];
  }).sort((a, b) => b.paid - b.price - a.paid + a.price);
  return [
    h('h2', {}, 'Tvoji računi'),
    h('ul', { class: 'facts' },
      h('li', {}, h('b', {}, `${money(Math.round(inMonth.reduce((sum, s) => sum + s.bill.total, 0)))} din`), `${month.toLocaleDateString('sr-Latn-RS', { month: 'long', year: 'numeric' })}, ${plural(inMonth.length, 'račun', 'računa', 'računa')}`),
      lasting.length >= 5 ? h('li', {}, h('b', {}, percent((1 - now / then) * 100)), `redovne cene onoga što kupuješ, od ${day(home.first, true)}`) : null,
      over >= .01 ? h('li', {}, h('b', {}, `+${money(cents(over))} din`), 'naplaćeno više nego u cenovnicima') : null),
    sales.length ? h('p', {}, h('b', {}, 'Kupuješ ovo, a sada je na pravoj akciji:')) : null,
    sales.length ? h('ul', { class: 'rows' }, sales.slice(0, 12).map(l => h('li', {}, h('a', { href: `#/p/${l.id}/${l.where}` },
      picture(l.id, l.p.i, l.p.c),
      h('span', { class: 'what' }, l.p.n, h('small', {}, `${shops[l.where].name} · platio si ${money(l.paid)}, ${shops[l.own].name} ${day(l.when, dateOf(l.when).getFullYear() !== dateOf(home.today).getFullYear())}`)),
      h('span', { class: 'price' }, h('b', {}, money(l.price))),
      h('span', { class: 'mark good' }, h('b', {}, percent(off(l.price, l.paid))), h('small', {}, 'nego kad si kupio')))))) : null,
    h('ul', { class: 'items' }, bills.items.map((bill, i) => {
      const wrong = seen[i]?.lines.filter(l => l.state === 'more' && l.list.exact).length;
      return h('li', {}, h('a', { class: 'what', href: `#/racun/${bills.key(bill)}` }, `${seen[i]?.shop.name ?? bill.store}, ${day(dayOf(bill.time, home.epoch), true)}`, h('small', { class: wrong ? 'bad' : null }, plural(bill.items.length, 'stavka', 'stavke', 'stavki'), wrong ? `, ${plural(wrong, 'viša cena', 'više cene', 'viših cena')} nego u cenovniku` : '')), h('span', { class: 'price' }, h('b', {}, money(bill.total))));
    })),
    h('p', { class: 'actions' }, h('button', { type: 'button', onclick: () => { if (confirm('Obrisati sve račune iz ovog browsera?')) { bills.items = []; bills.save(); redraw(); } } }, 'Obriši sve račune')),
  ];
}

/* ---------- one receipt ---------- */

export async function pageBill(id) {
  const sample = id === 'primer', bill = sample ? SAMPLE : bills.find(id);
  if (!bill) return [h('h1', {}, 'Tog računa nema u ovom browseru'), h('p', { class: 'actions' }, h('a', { class: 'button primary', href: '#/racun' }, 'Skeniraj račun'))];
  const { shop, own, when, old, chain, lines } = await look(bill);
  const checked = lines.filter(l => l.list), more = lines.filter(l => l.state === 'more'), over = more.reduce((sum, l) => sum + l.by * l.quantity, 0), exact = checked.every(l => l.list.exact);
  const sales = lines.filter(l => l.sale?.usual), fake = sales.filter(l => l.sale.real < .03);
  const known = lines.filter(l => l.p), sum = price => known.reduce((all, l) => all + price(l) * l.quantity, 0);
  const since = old && known.length ? 1 - sum(l => today(l.info)) / sum(l => l.price) : 0; // since a receipt older than our lists

  // The same products elsewhere: on that day, or today when the receipt is older than our lists.
  const others = mine.list.filter(s => shops[s].tax !== bill.tax), then = old ? home.today : when;
  const same = known.map(l => {
    const prices = new Map(others.filter(s => l.p.s[s] && !l.p.s[s].x).map(s => [s, listed(l.p.s[s], shops[s], then)?.prices[0]]).filter(([, price]) => price));
    return { ...l, name: l.p.n, middle: prices.size ? middle(prices.values()) : 0, prices };
  }).filter(l => l.prices.size);
  for (const l of same) l.prices.set(own, old ? today(l.info) : l.price);
  const ranked = totals(same, [own, ...others]).filter(r => !r.few), mineRow = ranked.find(r => r.shop === own), best = ranked[0];
  if (mineRow) mineRow.paid = !old;
  const saved = best && Math.round(mineRow.found - best.found - best.guess), compared = same.length > 1 && ranked.length > 1;

  const title = old && known.length ? (Math.round(since * 100) ? `Isto ovo danas košta ${whole.format(Math.abs(since * 100))}% ${since < 0 ? 'više' : 'manje'}` : 'Isto ovo danas košta jednako')
    : more.length && exact ? `Naplaćeno ${money(cents(over))} din više nego u cenovniku` : more.length ? 'Neke cene su više nego u cenovnicima' : checked.length ? 'Nijedna cena nije viša nego u cenovniku' : 'Cene sa ovog računa ne možemo da proverimo';
  return [
    h('h1', {}, title),
    h('div', { class: 'sub' },
      h('span', {}, `${sample ? 'Izmišljen račun, da vidiš kako radi. ' : ''}${bill.place.replace(/^\d+-/, '')}, ${day(when, true)}`),
      chain.length > 1 && !sample ? h('label', {}, 'Cenovnik: ', h('select', { onchange: e => { bill.shop = e.target.value; bills.save(); redraw(); } }, chain.map(s => h('option', { value: s.name, selected: s === shop }, s.name)))) : null),
    h('ul', { class: 'facts' },
      old ? known.length ? h('li', {}, h('b', {}, `${money(Math.round(sum(l => l.price)))} → ${money(Math.round(sum(l => today(l.info))))}`), `din za ${plural(known.length, 'stavku', 'stavke', 'stavki')} koje i danas postoje`) : null
        : h('li', {}, h('b', {}, `${checked.length} od ${lines.length}`), `${checked.length === 1 ? 'stavka je proverena' : 'stavki je provereno'}${more.length ? `, ${plural(more.length, 'cena je viša', 'cene su više', 'cena je više')} nego u cenovniku` : ''}`),
      sales.length ? h('li', {}, h('b', {}, `${sales.length - fake.length} od ${sales.length}`), 'popusta važi i prema uobičajenoj ceni') : null,
      compared ? h('li', {}, h('b', {}, saved >= 1 ? `−${money(saved)} din` : 'Najjeftinije'), saved >= 1 ? `${old ? 'koštalo bi danas' : 'koštalo bi'} isto ovo u prodavnici ${shops[best.shop].name}` : 'je baš tu gde si kupio, od tvojih prodavnica') : null),
    old ? h('p', { class: 'why' }, `Naši cenovnici počinju ${day(home.first, true)} Zato ne možemo da proverimo da li je tada naplaćeno tačno, ni da li su popusti bili pravi.`) : null,
    checked.length && !exact ? h('p', { class: 'why' }, `Za ${day(when)} nemamo cenovnik, pa poredimo sa najbližim proverama: ${[...new Set(checked.flatMap(l => l.list.days))].sort((a, b) => a - b).map(d => day(d)).join(' i ')} Cena je u međuvremenu mogla da se promeni.`) : null,
    more.length ? h('p', { class: 'why' }, 'Cenovnik važi za ceo lanac, a ne za jednu radnju. Pre reklamacije uporedi cenu na polici sa onom na računu.') : null,
    h('ul', { class: 'rows' }, [...lines].sort((a, b) => (b.state === 'more') - (a.state === 'more') || !!b.p - !!a.p).map(l => row(l, own))),
    ...(compared ? [h('h2', {}, 'Ista korpa u tvojim prodavnicama'), h('p', { class: 'count' }, `${old ? 'Po današnjim cenama. ' : ''}${same.length === lines.length ? 'Poredimo sve stavke sa računa.' : `Poredimo ${same.length} od ${lines.length} stavki, jer ostalo nismo našli u drugim lancima.`}`), ranking(ranked, same, mineRow)] : []),
    h('p', { class: 'actions' }, h('a', { class: 'button primary', href: '#/racun' }, sample ? 'Proveri svoj račun' : 'Svi računi'),
      !sample && h('button', { type: 'button', onclick: () => { bills.remove(bill); location.hash = '#/racun'; } }, 'Obriši ovaj račun')),
  ];
}

/** What is said about one line: [color, number, words]. */
function verdict({ p, info, state, list, by, sale, since }) {
  if (p && since !== false) return ['none', percent(since * 100), `danas ${money(today(info))}`];
  if (state === 'more') return [list.exact ? 'bad' : 'fair', `+${money(cents(by))}`, list.exact ? 'din više nego u cenovniku' : 'din više nego na proverama'];
  if (sale?.usual) return sale.real < .03 ? ['bad', percent(sale.real * 100), 'popust nije pravi'] : ['good', percent(sale.real * 100), VERDICT[LOWEST].short.toLowerCase()];
  if (state === 'less') return ['good', `−${money(cents(by))}`, 'din manje nego u cenovniku'];
  return ['none', '', { same: 'isto kao u cenovniku', between: 'između dve provere', unknown: 'tada nije bilo u cenovniku', missing: 'nismo prepoznali' }[state]];
}
function row(line, own) {
  const { id, name, p, quantity, price, total, list, sale, ask, told, guessed } = line, [color, big, small] = verdict(line);
  const notes = [quantity !== 1 && `${amount.format(quantity)} × ${money(price)}`, list && `u cenovniku ${list.prices.map(money).join(' ili ')}`, sale?.usual && `obično ${money(sale.usual)}`].filter(Boolean).join(' · ');
  const parts = [
    picture(id, p?.i, p?.c),
    h('span', { class: 'what' }, p ? p.n : name, notes && h('small', {}, notes)),
    h('span', { class: 'price' }, h('b', {}, money(total))),
    h('span', { class: 'mark ' + color }, big && h('b', {}, big), h('small', {}, small))];
  const el = h('li', {}, id ? h('a', { href: `#/p/${id}/${own}` }, parts) : h('div', {}, parts));
  if (guessed) el.append(h('p', { class: 'ask' }, `Na računu piše „${name.trim()}”. `, h('button', { type: 'button', onclick: () => { chosen.set(told, undefined); redraw(); } }, 'Nije to, izaberi ponovo')));
  if (ask?.length) {
    // Their prices are not shown, so that the choice is made by the product and not by the price that fits.
    const open = h('button', { type: 'button', onclick: async () => {
      open.disabled = true;
      const found = (await Promise.all(ask.map(async i => [i, await product(i)]))).filter(([, q]) => q?.s[own]);
      box.replaceChildren(...found.map(([i, q]) => h('button', { type: 'button', onclick: () => { chosen.set(told, i); redraw(); } }, picture(i, q.i, q.c), q.n)), h('span', {}, found.length ? 'Ako nije nijedan od ovih, ostavi ovako.' : 'Nismo našli ništa slično.'));
    } }, 'Koji je ovo proizvod?'), box = h('div', { class: 'ask' }, open);
    el.append(box);
  }
  return el;
}
