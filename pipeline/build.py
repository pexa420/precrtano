"""Turns the history into the files the site reads: site/d/."""
import json
import shutil
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from statistics import mean, median

import log
from basics import BASICS, cheapest, size
from names import key as receipt_key
from verdict import judge

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'site/d'
SHARDS = 1024
EPOCH = date(2026, 1, 1)
FOREVER = date(2100, 1, 1)
VERDICTS = ['lowest', 'repeats', 'same', 'dearer', 'permanent', 'new']


def offset(day):
    return (day - EPOCH).days if day and day < FOREVER else None


def shard(product):
    """The same function is in site/data.js."""
    h = 0
    for c in product:
        h = (h * 31 + ord(c)) % 1_000_003
    return h % SHARDS


def save(name, value):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, separators=(',', ':')), 'utf-8', newline='\n')


def stores(checks):
    """Every store with its own price list, in the order of chains.json."""
    found = []
    for chain in json.loads((ROOT / 'pipeline/chains.json').read_text('utf-8')):
        for name in chain.get('formats', {'': chain['name']}).values():
            key = f"{chain['id']}:{name}" if 'formats' in chain else chain['id']
            if checks.get(key) and (date.today() - checks[key][-1]).days <= 14:  # a store that stopped publishing
                found.append({'key': key, 'id': chain['id'], **{k: chain[k] for k in ('tax', 'receipt') if k in chain}, 'name': name, 'chain': chain['name'], 'place': chain.get('place', ''), 'days': [offset(d) for d in checks[key]]})
    return found


def strange(paid):
    """Stores whose price cannot be for the same thing (one barcode for a piece and for the whole box): {store}."""
    if len(paid) < 4:
        return set()
    middle = median(paid.values())
    return {s for s, p in paid.items() if not middle * .45 <= p <= middle * 2.2}


def percent(now, before):
    return round((1 - now / before) * 100, 1)


def main():
    products, history, checks, pictures, today = log.products(), log.prices(), log.checks(), log.pictures(), date.today()
    shops = stores(checks)
    index = {s['key']: i for i, s in enumerate(shops)}
    by_product = defaultdict(dict)
    for (store, product), prices in history.items():
        if store in index and prices[-1].regular:
            by_product[product][index[store]] = prices

    shards, search, sales, basic = defaultdict(dict), [], defaultdict(list), [defaultdict(list) for _ in BASICS]
    for product, sold in by_product.items():
        name, category, amount, unit = products[product]
        paid = {s: prices[-1].paid(today) for s, prices in sold.items()}
        odd = strange(paid)
        entry = {'n': name, 'c': category, 's': {}}
        if amount:
            entry['a'] = [amount, unit]
        if product in pictures:
            entry['i'] = pictures[product]
        for s, prices in sorted(sold.items()):
            info = {'h': [[offset(p.day), p.regular, p.sale, offset(p.start), offset(p.end)] if p.sale else [offset(p.day), p.regular] for p in prices]}
            if s in odd:
                info['x'] = 1
            now = prices[-1]
            if now.on_sale(today):
                verdict, usual, seen, on = judge(prices, checks[shops[s]['key']], today)
                info['v'] = [VERDICTS.index(verdict), usual, seen, on]
                if s not in odd:
                    elsewhere = [p for o, p in paid.items() if o not in odd and shops[o]['chain'] != shops[s]['chain']]
                    sales[s].append([product, name, category, now.regular, now.sale, offset(now.start), offset(now.end), VERDICTS.index(verdict), usual, seen, on,
                                     len(sold), min(elsewhere, default=0), round(median(elsewhere), 2) if elsewhere else 0, pictures.get(product, '')])
            entry['s'][s] = info
        shards[shard(product)][product] = entry
        fair = [p for s, p in paid.items() if s not in odd]
        search.append((len({shops[s]['chain'] for s in sold}), len(sold), product, name, category, min(fair)))
        for i in range(len(BASICS)):
            held = size(i, name, category, amount, unit)
            if held:
                for s, price in paid.items():
                    basic[i][s].append((round(price / held, 2), product))

    if OUT.exists():
        shutil.rmtree(OUT)
    for number, entries in shards.items():
        save(f'p/{number}.json', entries)
    search.sort(key=lambda r: (-r[0], -r[1], r[3]))
    lines = [f'{product}\t{name}\t{category}\t{price:g}\t{chains}\t{pictures.get(product, "")}' for chains, _, product, name, category, price in search]
    for chain, pairs in log.names().items():
        same = defaultdict(list)
        for product, name in sorted(pairs):
            if product in by_product and product not in same[receipt_key(name)]:
                same[receipt_key(name)].append(product)
        save(f'names-{chain}.json', {name: ' '.join(found) for name, found in same.items() if name and found})
    shared = sum(r[0] > 1 for r in search)
    save('search-1.txt', '\n'.join(lines[:shared]))  # what many stores sell loads first
    save('search-2.txt', '\n'.join(lines[shared:]))

    once = {}  # the same sale in IDEA, Roda and Mercator is one sale
    for s, shop in enumerate(shops):
        rows = sales[s]
        rows.sort(key=lambda r: -(percent(r[4], r[8]) if r[8] else -999))
        save(f'a/{s}.json', rows)
        shop['products'] = sum(s in sold for sold in by_product.values())
        shop['sales'] = len(rows)
        shop['verdicts'] = [Counter(r[7] for r in rows)[i] for i in range(len(VERDICTS))]
        judged = []
        for r in rows:
            says, really = percent(r[4], r[3]), percent(r[4], r[8]) if r[8] else None
            if really is not None and abs(really) < 80:
                judged.append((says, really))
            else:
                really = None
            once[shop['chain'], r[0], r[3], r[4]] = (r[7], says, really)
        if len(judged) >= 50:
            shop['says'], shop['is'] = (round(mean(column), 1) for column in zip(*judged))

    chosen = [cheapest(offers) for offers in basic]
    middle = [round(median(p for p, _ in c.values()), 2) for c in chosen]
    save('basics.json', [{'name': b[0], 'middle': m, 'stores': {s: [p, k, products[k][0]] for s, (p, k) in sorted(c.items())}} for b, m, c in zip(BASICS, middle, chosen)])

    # For the first page: well known products, one per name, each once. A good one is not cheaper anywhere else;
    # a fake one is not even cheaper than in most other stores.
    def examples(fits, key, count=12):
        found, seen, per_chain = [], set(), Counter()
        for row, s in sorted(((r, s) for s, rows in sales.items() for r in rows if r[11] >= 12 and r[3] >= 100 and r[9] >= 4 and fits(r)), key=lambda x: key(x[0]), reverse=True):
            words = row[1].split()[0]
            if row[0] not in seen and words not in seen and per_chain[shops[s]['chain']] < 3:
                seen |= {row[0], words}
                per_chain[shops[s]['chain']] += 1
                found.append([s, *row])
            if len(found) == count:
                break
        return found

    total = Counter(verdict for verdict, _, _ in once.values())
    judged = [(says, really) for _, says, really in once.values() if really is not None]
    save('home.json', {
        'today': offset(today), 'epoch': EPOCH.isoformat(), 'first': offset(min(d for days in checks.values() for d in days)),
        'shops': [{k: v for k, v in s.items() if k != 'key'} for s in shops],
        'products': len(search), 'shared': shared, 'prices': sum(len(sold) for sold in by_product.values()),
        'sales': sum(total.values()), 'verdicts': [total[i] for i in range(len(VERDICTS))],
        'says': round(mean(a for a, _ in judged), 1), 'is': round(mean(b for _, b in judged), 1),
        'good': examples(lambda r: r[7] == 0 and percent(r[4], r[8]) < 75 and r[4] <= r[12], lambda r: percent(r[4], r[8])),
        'fake': examples(lambda r: r[7] in (2, 3) and abs(percent(r[4], r[8])) < 40 and r[4] >= r[13], lambda r: percent(r[4], r[3])),
    })
    print(f"{len(search)} proizvoda, {sum(total.values())} akcija: pise -{round(mean(a for a, _ in judged), 1)}%, stvarno -{round(mean(b for _, b in judged), 1)}%")
    print(dict(zip(VERDICTS, (total[i] for i in range(len(VERDICTS))))))


if __name__ == '__main__':
    main()
