"""Downloads today's official price lists into .cache/. Links change, so they are looked up on data.gov.rs every time."""
import json
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / '.cache'
CHAINS = json.loads((ROOT / 'pipeline/chains.json').read_text('utf-8'))
AGENT = 'Mozilla/5.0 (compatible; precrtano)'


def resource(chain):
    """The address of the chain's current price list."""
    request = urllib.request.Request(f"https://data.gov.rs/api/1/datasets/{chain['dataset']}/", headers={'User-Agent': AGENT})
    found = json.load(urllib.request.urlopen(request, timeout=60))['resources']
    found = [r for r in found if r['format'] == 'csv' and r['title'] != 'EAN']
    return max(found, key=lambda r: r['last_modified'])['url']


def curl(url, target):
    # curl, because it uses the certificates of the system: Python on Windows does not trust the one of lidl.rs.
    part = target.with_suffix('.part')
    subprocess.run(['curl', '-sSfL', '--compressed', '--retry', '3', '--retry-delay', '4', '--connect-timeout', '20', '--max-time', '240', '-A', AGENT, '-o', part, url], check=True, capture_output=True, text=True)
    part.replace(target)


def fetch(chain):
    try:
        curl(resource(chain), CACHE / f"{chain['id']}.csv")
        if chain['id'] == 'lidl':
            curl('https://www.lidl.rs/explore/assets/webPriceData/rs/EAN.csv', CACHE / 'lidl-ean.csv')
        return chain['id'], None
    except Exception as e:  # one broken chain must not stop the others
        return chain['id'], (getattr(e, 'stderr', '') or str(e)).strip()


if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True)
    for old in CACHE.glob('*'):
        old.unlink()  # a list that fails today must not be read as today's
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(fetch, CHAINS))
    failed = [r for r in results if r[1]]
    for name, error in failed:
        print(f'! {name}: {error}')
    print(f'{len(results) - len(failed)} od {len(results)} cenovnika')
    sys.exit(len(failed) > len(results) / 2)
