"""Makes small copies of the pictures, data/pictures.zip, because the servers of Open Food Facts are slow for a whole list.

Only for products that at least two chains sell, or that are on sale: the others are rarely seen. Pictures already in the
zip are kept. Run by hand after pictures.py and build.py. Needs Pillow, pyarrow and fsspec[http], which nothing else does.

Open Food Facts asks that many pictures are taken from its storage at Amazon, where only the originals are. A picture that
a volunteer cropped is not there, so it is taken from their server, one at a time as they ask.
"""
import io
import json
import re
import sys
import time
import urllib.request
import zipfile
from bisect import bisect_left
from concurrent.futures import ThreadPoolExecutor
from threading import local

import fsspec
import pyarrow.parquet as parquet
from PIL import Image, ImageOps

import log
from fetch import AGENT, ROOT

SETS = {'f': 'food', 'b': 'beauty', 'e': 'petfood'}  # openproductsfacts.org has no such file
SITES = SETS | {'p': 'products'}
PIXELS = 156  # 52 on the page, for screens with three times as many
COLUMNS = ['code'] + [f'images.list.element.{c}' for c in ('key', 'imgid', 'rev', 'sizes.full.w', 'sizes.full.h')]
TARGET = log.DATA / 'pictures.zip'


def shown():
    found = {line.split('\t')[0] for line in (ROOT / 'site/d/search-1.txt').read_text('utf-8').split('\n')}
    for path in (ROOT / 'site/d/a').glob('*.json'):
        found |= {row[0] for row in json.loads(path.read_text('utf-8'))}
    return found


def folder(product):
    return re.sub('^(...)(...)(...)', r'\1/\2/\3/', product.zfill(13))


def original(images, code):
    """The number of the original when the chosen picture is the whole of it, not a part."""
    language, version = code[1:].rsplit('.', 1)
    by_key = {i['key']: i for i in images or []}
    front = by_key.get(f'front_{language}')
    raw = front and by_key.get(str(front['imgid']))
    if raw and front['rev'] == int(version) and front['sizes'] and raw['sizes'] and front['sizes']['full'] == raw['sizes']['full']:
        return front['imgid']


def originals(name, wanted):
    """{product: number of the original} from the export for analysis: only the needed columns of the needed parts are read."""
    def file(**how):
        return fsspec.open(f'https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/{name}.parquet', **how).open()
    about = parquet.ParquetFile(file(block_size=2 ** 24, cache_type='readahead')).metadata
    column = next(i for i in range(about.num_columns) if about.row_group(0).column(i).path_in_schema == 'code')
    codes, mine, found = sorted({p.zfill(n) for p in wanted for n in (8, 13)}), local(), {}

    def needed(group):
        limits = about.row_group(group).column(column).statistics
        at = bisect_left(codes, limits.min) if limits else 0
        return not limits or at < len(codes) and codes[at] <= limits.max

    def read(group):
        for attempt in range(5):
            try:
                if not hasattr(mine, 'file'):
                    mine.file = parquet.ParquetFile(file(block_size=2 ** 18, cache_type='none'), metadata=about, pre_buffer=True)
                rows = mine.file.read_row_group(group, columns=COLUMNS, use_threads=False)
                break
            except Exception:
                mine.__dict__.clear()
                time.sleep(3 * attempt)
        else:
            return print('! deo', group)
        products = [(code or '').lstrip('0') for code in rows.column('code').to_pylist()]
        at = [i for i, p in enumerate(products) if p in wanted]
        for i, images in zip(at, rows.column('images').take(at).to_pylist() if at else []):
            number = original(images, wanted[products[i]])
            if number:
                found[products[i]] = number

    # With 24 at once, a tenth of the parts could not be read.
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(read, filter(needed, range(about.num_row_groups))))
    return found


def copy(address):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(address, headers={'User-Agent': AGENT}), timeout=30) as answer:
                picture = ImageOps.exif_transpose(Image.open(io.BytesIO(answer.read()))).convert('RGB')
            picture.thumbnail((PIXELS, PIXELS), Image.LANCZOS)
            out = io.BytesIO()
            picture.save(out, 'webp', quality=62, method=6)
            return out.getvalue()
        except Exception:
            time.sleep(2 * attempt)


def main():
    pictures, wanted = log.pictures(), shown()
    copies = {n: z.read(n) for z in [zipfile.ZipFile(TARGET)] for n in z.namelist()} if TARGET.exists() else {}
    left = {p: c for p, c in pictures.items() if p in wanted and f'{p}.webp' not in copies}
    whole = {}
    for letter, name in SETS.items():
        whole |= originals(name, {p: c for p, c in left.items() if c[0] == letter})
        print(name, len(whole), flush=True)

    def add(product, address):
        data = copy(address)
        if data:
            copies[f'{product}.webp'] = data
        return bool(data)

    storage = [p for p in whole if pictures[p][0] == 'f']  # the storage has only food
    with ThreadPoolExecutor(12) as pool:
        print('Amazon', sum(pool.map(lambda p: add(p, f'https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/data/{folder(p)}/{whole[p]}.400.jpg'), storage)), 'od', len(storage), flush=True)
    rest = [p for p in left if f'{p}.webp' not in copies]
    print('server', sum(add(p, f'https://images.open{SITES[pictures[p][0]]}facts.org/images/products/{folder(p)}/front_{pictures[p][1:]}.200.jpg') for p in rest), 'od', len(rest))
    with zipfile.ZipFile(TARGET, 'w') as file:
        for name in sorted(copies):
            file.writestr(zipfile.ZipInfo(name), copies[name])
    print(f'{len(copies)} slika, {TARGET.stat().st_size / 1e6:.0f} MB')


if __name__ == '__main__':
    sys.exit(main())
