"""Reads the downloaded price lists and adds what changed to the history."""
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date, datetime
from functools import lru_cache
from pathlib import Path

import log
from log import Price
from names import best, common_amount, latin

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / '.cache'


@lru_cache(None)
def number(text):
    text = text.strip('\0 ')
    if ',' in text:
        text = text.replace('.', '').replace(',', '.')
    try:
        return max(0.0, round(float(text), 2))
    except ValueError:
        return 0.0


@lru_cache(None)
def day(text):
    text = text.strip('\0 ')[:10]
    for form in ('%d-%m-%Y', '%Y-%m-%d', '%d.%m.%Y'):
        try:
            return datetime.strptime(text, form).date()
        except ValueError:
            pass
    return None


@lru_cache(None)
def barcode(code):
    """The barcode if it is a real one, the same in every store. None for codes a store made up: scales, own numbering, zeros."""
    code = re.sub(r'\D', '', code).lstrip('0')
    if len(code) not in (8, 11, 12, 13) or len(code) == 13 and code[0] == '2' or len(code) == 8 and code[0] == '2':
        return None
    full = code.zfill(13)
    check = -sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(full[:12])) % 10
    return code if check == int(full[12]) else None


def lidl_barcodes():
    """Lidl lists its own products under internal codes, and their real barcodes in a separate file."""
    path, real = CACHE / 'lidl-ean.csv', {}
    if path.exists():
        for row in csv.reader(path.open(encoding='utf-8-sig', newline=''), delimiter=';'):
            if len(row) > 2 and not barcode(row[0]) and barcode(row[2]):
                real.setdefault(row[0].strip(), row[2].strip())
    return real


def parse(chain, path):
    """{store: {day: {product: Price}}}, {product: [(name, brand, category)]}"""
    lists, found = defaultdict(lambda: defaultdict(dict)), defaultdict(list)
    real = lidl_barcodes() if chain['id'] == 'lidl' else {}
    formats = chain.get('formats')
    for row in csv.reader(path.open(encoding='utf-8-sig', errors='replace', newline=''), delimiter=';'):
        if len(row) < 15 or not row[0].strip().isdigit():
            continue
        when, regular = day(row[7]), number(row[8])
        if not when or not regular:
            continue
        store = chain['id']
        if formats:
            if row[6].strip() not in formats:
                continue
            store += ':' + formats[row[6].strip()]
        code = real.get(row[4].strip(), row[4].strip())
        product = barcode(code) or f"{chain['id']}-{re.sub(r'[^0-9A-Za-z]', '', code).lstrip('0') or '0'}"
        if product.endswith('-0'):
            continue  # no code at all: nothing to follow the price by
        sale = number(row[10])
        price = Price(when, regular, sale, day(row[11]), day(row[12])) if 0 < sale < regular else Price(when, regular, 0, None, None)
        current = latin(row[14]).strip().upper().startswith('V')
        if current and when > date.today():
            continue
        known = lists[store][when].get(product)
        if not known or price.paid(when) < known.paid(when):  # listed twice: the shelf shows the lower one
            lists[store][when][product] = price
        found[product].append((latin(row[2]).strip(), latin(row[3]).strip(), int(row[0])))
    return lists, found


def changes(lists, last, checked):
    """Rows for the log, and the days read. `last` is what each product cost when the store was last read. A list with half of the products missing is a mistake of the store, not a change."""
    rows, days = [], []
    size = sum(p.regular > 0 for p in last.values())
    for when in sorted(lists):
        listed = lists[when]
        if checked and when <= checked[-1] or len(listed) < size / 2:
            continue
        for product, price in listed.items():
            if product not in last or last[product][1:] != price[1:]:
                rows.append((product, price))
                last[product] = price
        for product, price in list(last.items()):
            if price.regular and product not in listed:
                last[product] = Price(when, 0, 0, None, None)
                rows.append((product, last[product]))
        days.append(when)
        size = len(listed)
    return rows, days


def money(value):
    return f'{value:.2f}'.rstrip('0').rstrip('.') if value else ''


def main():
    today = date.today()
    if (log.DATA / today.isoformat()).exists():
        return print(f'Dan {today} je već upisan.')
    checked, known, written, last = log.checks(), log.products(), log.names(), defaultdict(dict)
    for (store, product), prices in log.prices().items():
        last[store][product] = prices[-1]
    price_rows, check_rows, name_rows, new = [], [], [], defaultdict(list)
    for chain in json.loads((ROOT / 'pipeline/chains.json').read_text('utf-8')):
        path = CACHE / f"{chain['id']}.csv"
        if not path.exists():
            continue
        lists, found = parse(chain, path)
        if not lists:
            print(f"! {chain['id']}: prazan ili nepoznat format")
        for store, by_day in lists.items():
            rows, days = changes(by_day, last[store], checked.get(store))
            price_rows += [(store, product, p.day, money(p.regular), money(p.sale), p.start or '', p.end or '') for product, p in rows]
            check_rows += [(store, d) for d in days]
        if chain.get('receipt') == 'names':
            name_rows += [(chain['id'], *pair) for pair in sorted({(p, n) for p, names in found.items() for n, _, _ in names} - written[chain['id']])]
        for product, names in found.items():
            if product not in known:
                new[product] += names
    product_rows = []
    for product, seen in new.items():
        value, unit = common_amount([n for n, _, _ in seen])
        product_rows.append((product, best({(n, b) for n, b, _ in seen}), Counter(c for _, _, c in seen).most_common(1)[0][0], value or '', unit))
    if not check_rows:
        sys.exit('Nema novih cenovnika.')
    log.write(today, 'prices', price_rows)
    log.write(today, 'products', product_rows)
    log.write(today, 'names', name_rows)
    log.write(today, 'checks', check_rows)
    print(f'{len(price_rows)} promena cena, {len(product_rows)} novih proizvoda, {len({s for s, _ in check_rows})} prodavnica')


if __name__ == '__main__':
    main()
