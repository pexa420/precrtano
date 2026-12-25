# Precrtano

**Is the sale really a sale?** Precrtano ("crossed out") checks the sale prices of Serbian supermarkets against what the same store was actually charging in the previous months.

![Home page](docs/pocetna.jpg)

On 24 December 2026, sale labels in 47 stores promised **−22%** on average. Compared with the usual price, the real saving was **−15%**, and about one sale in six was not cheaper than usual at all.

## What it does

- **Checks your receipt.** Scan the QR code of a receipt from Maxi, IDEA, Roda or Mercator. Every item is compared with the chain's official price list for that day, so you see if the till charged more, which discounts were real, and what the same basket would have cost elsewhere.
- **Checks every sale.** The verdict compares the sale price with the median price the store charged before the sale, not with the crossed-out one.
- **Shows the price through time** for 116,000 products, in all stores that sell them.
- **Compares a whole basket**, with your own products or a ready basket of 20 basics, and tells you when splitting it between two stores pays off.
- Searches by name (with or without č, ć, š, ž, đ, or in Cyrillic) and by barcode.

No account and no tracking. The basket and the chosen stores stay in your browser, and receipts are not stored anywhere.

## How it works

```
data.gov.rs ──> fetch.py ──> ingest.py ──> data/<day>/*.csv.gz ──> build.py ──> site/d/*.json ──> static site
  37 lists       curl         clean up       only what changed        verdicts     1024 shards
```

Serbian retailers must publish their price lists as open data. A GitHub Action reads them every day, saves the changes and publishes the site.

```
QR code ──> zxing (WebAssembly, in the browser) ──> server.py ──> tax office ──> receipt.js: match, compare
```

Decisions worth explaining:

- **The history is an append-only log of changes** ([`log.py`](pipeline/log.py)). Most prices do not change from day to day, so a day costs little space, and git keeps the database for free.
- **Verdicts are computed once, in Python** ([`verdict.py`](pipeline/verdict.py)), and only shown by the browser. The method is a small pure function with tests.
- **One observation per week.** The lists come with one snapshot per month before the project started and one per day after it. Without this, a week of daily checks would outweigh three months of history.
- **Static shards instead of a server.** A product lives in one of 1024 JSON files, picked by a hash of its barcode that Python and JavaScript compute the same way. Opening a product downloads about 7 KB.
- **Matching a receipt.** Maxi prints barcodes into the receipt data. IDEA, Roda and Mercator do not, but the name on the receipt is the beginning of the name in their price list, so a name counts only when exactly one product starts with it. No fuzzy matching: a wrong product would mean a false accusation ([`receipt.js`](site/receipt.js)).
- **A small server only for receipts.** The tax office does not let other sites read a receipt from the browser. [`server.py`](server.py) accepts only links to a receipt, and leaves out the cashier and the buyer. Everything else on the site is static.
- **Uncertainty is shown.** When there is no price list for the day of the receipt, the checks before and after it are used and the page says so.
- **Bad data is expected.** Stores publish internal codes as barcodes, one barcode for a piece and for the whole box, and sometimes half a list. Check digits, medians across stores and a size check catch these ([`ingest.py`](pipeline/ingest.py), [`build.py`](pipeline/build.py)).

Python standard library and plain JavaScript, no build step. The only dependency is the QR reader, [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), kept in `site/zxing` and loaded only when something is scanned.

## Run it

Python 3.12+ and curl:

```
python pipeline/ingest.py   # optional, after pipeline/fetch.py: adds today's prices
python pipeline/build.py    # makes site/d
python server.py            # http://localhost:8824
```

Tests:

```
python tests/test_pipeline.py
node --test tests/*.test.mjs
```

## Limits

- Receipts work only where `server.py` runs. On a static host such as GitHub Pages the rest of the site works, but only the sample receipt can be opened.
- Lidl receipts are not supported: the names on them are too short to tell similar products apart.
- Products that a chain no longer sells are not recognised on older receipts.
- Before 24 December 2026 there is one check per month, so a sale that started and ended between two checks is not seen.
- Some chains keep a long clearance in the price list. Its price is the usual one for that store, so the saving counts as 0% even when no other store is cheaper. The product page says when that is the case.
- The price in a particular shop can differ from the list, and the lists do not say when a price needs a loyalty card.
- The basic basket takes the cheapest product of each kind, whatever the brand or quality. Products are recognised by name, so some are missed.
- Two chains are left out: Lilly published almost no current prices, and Kengur publishes a separate list for each shop.

A verdict says what the price was, not why.

---

## Na srpskom

**Precrtano** proverava da li je akcija stvarno akcija. Akcijsku cenu ne poredi sa precrtanom, nego sa onom koju je ista prodavnica naplaćivala prethodnih meseci. Uz to pokazuje istoriju cene, gde je proizvod najjeftiniji i u kojoj prodavnici cela korpa košta najmanje. Kad skeniraš QR kod sa fiskalnog računa, poredi naplaćene cene sa zvaničnim cenovnikom za taj dan.

Podaci su zvanični cenovnici trgovaca sa [Portala otvorenih podataka](https://data.gov.rs/). Sajt nije povezan ni sa jednim trgovcem. Cena na polici je merodavna.

## License

Code: [MIT](LICENSE). Font: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License. QR reader: zxing-wasm, [MIT](site/zxing/LICENSE), built from zxing-cpp, [Apache 2.0](site/zxing/LICENSE-zxing-cpp). Price data: retailers' price lists from [data.gov.rs](https://data.gov.rs/), under the licence stated there.
