"""The history of prices: data/<day>/prices.csv.gz holds only what changed that day, and is never edited afterwards.

Everything the site shows is computed by reading these files in order. A row says: in this store, from this date,
the product costs `regular`, or `sale` between `start` and `end`. An empty `regular` means it is no longer sold.
"""
import csv
import gzip
import io
import re
import zipfile
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import NamedTuple

DATA = Path(__file__).resolve().parent.parent / 'data'


class Price(NamedTuple):
    day: date
    regular: float  # 0 = no longer sold
    sale: float  # 0 = no sale
    start: date | None
    end: date | None

    def on_sale(self, day):
        return 0 < self.sale < self.regular and (not self.start or self.start <= day) and (not self.end or day <= self.end)

    def paid(self, day):
        """What the customer pays on that day."""
        return self.sale if self.on_sale(day) else self.regular


def read(name):
    for path in sorted(DATA.glob(f'*/{name}.csv.gz')):
        with gzip.open(path, 'rt', encoding='utf-8', newline='') as f:
            yield from csv.reader(f)


def write(day, name, rows):
    folder = DATA / day.isoformat()
    folder.mkdir(parents=True, exist_ok=True)
    text = io.StringIO()
    csv.writer(text, lineterminator='\n').writerows(rows)
    (folder / f'{name}.csv.gz').write_bytes(gzip.compress(text.getvalue().encode('utf-8'), mtime=0))


def day_or_none(text):
    return date.fromisoformat(text) if text else None


def prices():
    """{(store, product): [Price, ...]} in order of time."""
    history, days = defaultdict(list), {'': None}
    for store, product, *dates_and_prices in read('prices'):
        day, regular, sale, start, end = dates_and_prices
        for text in (day, start, end):
            if text not in days:
                days[text] = date.fromisoformat(text)
        history[store, product].append(Price(days[day], float(regular or 0), float(sale or 0), days[start], days[end]))
    return history


def products():
    """{product: (name, category, amount, unit)}. The first name a product got is the one it keeps."""
    return {product: (name, int(category), float(amount or 0), unit) for product, name, category, amount, unit in read('products')}


def names():
    """{chain: {(product, name)}}: how a store writes its products, for stores whose receipts have no barcodes."""
    found = defaultdict(set)
    for chain, product, name in read('names'):
        found[chain].add((product, name))
    return found


def pictures():
    """{product: 'f' + 'en.97'}: where its picture is. The rest of the address is always the same, see site/pictures.js.
    A capital letter means that a small copy is in pictures.zip."""
    path, copies, found = DATA / 'pictures.csv.gz', DATA / 'pictures.zip', {}
    own = set(zipfile.ZipFile(copies).namelist()) if copies.exists() else ()
    if path.exists():
        with gzip.open(path, 'rt', encoding='utf-8', newline='') as f:
            for product, address in csv.reader(f):
                site, folder, version = re.fullmatch(r'(\w+)/(.+)/front_(.+)', address).groups()
                if folder == re.sub('^(...)(...)(...)', r'\1/\2/\3/', product.zfill(13)):
                    letter = {'petfood': 'e'}.get(site, site[0])
                    found[product] = (letter.upper() if f'{product}.webp' in own else letter) + version
    return found


def checks():
    """{store: [day, ...]}: the days on which the store's whole price list was read."""
    found = defaultdict(list)
    for store, day in read('checks'):
        found[store].append(date.fromisoformat(day))
    return found
