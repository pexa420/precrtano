"""Finds a picture for every product that has one on Open Food Facts or its sister sites, and writes data/pictures.csv.gz.

Only the address is kept. The pictures are taken by volunteers and free to use with attribution (CC BY-SA). Run by hand
once in a while: it reads the whole export, about 1.6 GB, without saving it.
"""
import csv
import gzip
import io
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import log
from fetch import AGENT

SITES = ('food', 'beauty', 'products', 'petfood')
PICTURE = re.compile(r'https://images\.open(\w+?)facts\.org/images/products/([\d/]+/front_\w+\.\d+)\.\d+\.jpg')


def pictures(lines, wanted):
    """{product: 'food/544/900/005/1981/front_en.97'} from the rows of an export."""
    rows = csv.reader(lines, delimiter='\t', quoting=csv.QUOTE_NONE)
    head, found = next(rows), {}
    code, picture = head.index('code'), head.index('image_small_url')
    for row in rows:
        if len(row) > picture and row[picture]:
            product, address = row[code].lstrip('0'), PICTURE.fullmatch(row[picture])
            if product in wanted and address:
                found[product] = f'{address[1]}/{address[2]}'
    return found


def site(name, wanted):
    request = urllib.request.Request(f'https://static.open{name}facts.org/data/en.open{name}facts.org.products.csv.gz', headers={'User-Agent': AGENT})
    with urllib.request.urlopen(request, timeout=120) as answer:
        return pictures(io.TextIOWrapper(gzip.GzipFile(fileobj=answer), encoding='utf-8', errors='replace', newline='\n'), wanted)


if __name__ == '__main__':
    csv.field_size_limit(10 ** 7)
    wanted = {p for p in log.products() if p.isdigit()}
    with ThreadPoolExecutor(len(SITES)) as pool:
        parts = list(pool.map(lambda name: site(name, wanted), SITES))
    found = {k: v for part in reversed(parts) for k, v in part.items()}
    text = io.StringIO()
    csv.writer(text, lineterminator='\n').writerows(sorted(found.items()))
    (log.DATA / 'pictures.csv.gz').write_bytes(gzip.compress(text.getvalue().encode(), mtime=0))
    print(f'{len(found)} slika za {len(wanted)} proizvoda sa barkodom', [len(p) for p in parts])
