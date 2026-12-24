# Precrtano

**Is the sale really a sale?** Precrtano ("crossed out") checks the sale prices of Serbian supermarkets against what the same store was actually charging in the previous months.

![Home page](docs/pocetna.jpg)

On 24 December 2026, sale labels in 47 stores promised **−22%** on average. Compared with the usual price, the real saving was **−15%**, and about one sale in six was not cheaper than usual at all.

## What it does

- **Checks every sale.** The verdict compares the sale price with the median price the store charged before the sale, not with the crossed-out one.
- **Shows the price through time** for 116,000 products, in all stores that sell them.
- **Compares a whole basket**, with your own products or a ready basket of 20 basics, and tells you when splitting it between two stores pays off.
- Searches by name (with or without č, ć, š, ž, đ, or in Cyrillic) and by barcode.

No account, no tracking, no backend. The basket and the chosen stores stay in your browser.

## How it works

```
data.gov.rs ──> fetch.py ──> ingest.py ──> data/<day>/*.csv.gz ──> build.py ──> site/d/*.json ──> static site
  37 lists       curl         clean up       only what changed        verdicts     1024 shards
```

Serbian retailers must publish their price lists as open data. A GitHub Action reads them every day, saves the changes and publishes the site.

Decisions worth explaining:

- **The history is an append-only log of changes** ([`log.py`](pipeline/log.py)). Most prices do not change from day to day, so a day costs little space, and git keeps the database for free.
- **Verdicts are computed once, in Python** ([`verdict.py`](pipeline/verdict.py)), and only shown by the browser. The method is a small pure function with tests.
- **One observation per week.** The lists come with one snapshot per month before the project started and one per day after it. Without this, a week of daily checks would outweigh three months of history.
- **Static shards instead of a server.** A product lives in one of 1024 JSON files, picked by a hash of its barcode that Python and JavaScript compute the same way. Opening a product downloads about 7 KB.
- **Bad data is expected.** Stores publish internal codes as barcodes, one barcode for a piece and for the whole box, and sometimes half a list. Check digits, medians across stores and a size check catch these ([`ingest.py`](pipeline/ingest.py), [`build.py`](pipeline/build.py)).

Python standard library and plain JavaScript, no dependencies and no build step.

## Run it

Python 3.12+ and curl:

```
python pipeline/ingest.py   # optional, after pipeline/fetch.py: adds today's prices
python pipeline/build.py    # makes site/d
python -m http.server 8824 --directory site
```

Tests:

```
python tests/test_pipeline.py
node --test tests/basket.test.mjs
```

## Limits

- Before 24 December 2026 there is one check per month, so a sale that started and ended between two checks is not seen.
- Some chains keep a long clearance in the price list. Its price is the usual one for that store, so the saving counts as 0% even when no other store is cheaper. The product page says when that is the case.
- The price in a particular shop can differ from the list, and the lists do not say when a price needs a loyalty card.
- The basic basket takes the cheapest product of each kind, whatever the brand or quality. Products are recognised by name, so some are missed.
- Two chains are left out: Lilly published almost no current prices, and Kengur publishes a separate list for each shop.

A verdict says what the price was, not why.

---

## Na srpskom

**Precrtano** proverava da li je akcija stvarno akcija. Akcijsku cenu ne poredi sa precrtanom, nego sa onom koju je ista prodavnica naplaćivala prethodnih meseci. Uz to pokazuje istoriju cene, gde je proizvod najjeftiniji i u kojoj prodavnici cela korpa košta najmanje.

Podaci su zvanični cenovnici trgovaca sa [Portala otvorenih podataka](https://data.gov.rs/). Sajt nije povezan ni sa jednim trgovcem. Cena na polici je merodavna.

## License

Code: [MIT](LICENSE). Font: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License. Price data: retailers' price lists from [data.gov.rs](https://data.gov.rs/), under the licence stated there.
