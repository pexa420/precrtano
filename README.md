# Precrtano

**Is the sale really a sale?** Precrtano ("crossed out") checks the sale prices of Serbian supermarkets against what the same store was actually charging in the previous months.

**[Open Precrtano](https://pexa420.github.io/precrtano/)** (in Serbian)

![Home page](docs/pocetna.jpg)

On 24 December 2026, sale labels in 47 stores promised **−22%** on average. Compared with the usual price, the real saving was **−15%**, and about one sale in six was not cheaper than usual at all.

## What it does

![A made-up receipt: one price is higher than in the price list](docs/racun.jpg)

- **Checks your receipt.** Scan the QR code of a receipt from one of 12 chains (Maxi, IDEA, Roda, Mercator, Lidl, Univerexport, Super Vero, PerSu, Gomex, Metro, dm and three smaller ones). Every item is compared with the chain's official price list for that day, so you see if the till charged more, which discounts were real, and what the same basket would have cost elsewhere.
- **Remembers your receipts**, only in your browser: how much you spent, how the prices of what you buy have changed, and which of those products are on a real sale now.
- **Checks every sale.** The verdict compares the sale price with the median price the store charged before the sale, not with the crossed-out one.
- **Shows the price through time** for 116,000 products, in all stores that sell them.
- **Compares a whole basket**, with your own products or a ready basket of 20 basics, and tells you when splitting it between two stores pays off.
- Searches by name (with or without č, ć, š, ž, đ, or in Cyrillic) and by barcode.

It can be installed on a phone, and opens without internet with what was seen the last time.

No account and no tracking. The basket, the chosen stores and the receipts stay in your browser. The server only passes a receipt on and does not save it. Larger pictures, and small ones of less common products, load from the servers of Open Food Facts.

## How it works

```
data.gov.rs ──> fetch.py ──> ingest.py ──> data/<day>/*.csv.gz ──> build.py ──> site/d/*.json ──> static site
  37 lists       curl         clean up       only what changed        verdicts     1024 shards
```

Serbian retailers must publish their price lists as open data. A GitHub Action reads them every day, saves the changes and publishes the site.

```
QR code ──> zxing (WebAssembly, in the browser) ──> api/racun.py ──> tax office ──> receipt.js: match, compare
```

Decisions worth explaining:

- **The history is an append-only log of changes** ([`log.py`](pipeline/log.py)). Most prices do not change from day to day, so a day costs little space, and git keeps the database for free.
- **Verdicts are computed once, in Python** ([`verdict.py`](pipeline/verdict.py)), and only shown by the browser. The method is a small pure function with tests.
- **One observation per week.** The lists come with one snapshot per month before the project started and one per day after it. Without this, a week of daily checks would outweigh three months of history.
- **Static shards instead of a server.** A product lives in one of 1024 JSON files, picked by a hash of its barcode that Python and JavaScript compute the same way. Opening a product downloads about 7 KB.
- **Matching a receipt.** Maxi prints barcodes into the receipt data. Others do not, but the name on the receipt is often the beginning of the name in their price list, so a name counts only when exactly one product starts with it. No fuzzy matching: a wrong product would mean a false accusation. When a till shortens a name too much, the visitor picks the product from a few suggestions, without seeing their prices, and the choice is remembered ([`receipt.js`](site/receipt.js)).
- **Pictures that may be used.** They come from [Open Food Facts](https://world.openfoodfacts.org/) and its sister sites, matched by barcode ([`pictures.py`](pipeline/pictures.py), run by hand once in a while). Only the short part of the address that cannot be computed from the barcode is kept, and the browser loads a picture when it comes into view. Small copies of the 10,000 most common ones are on the site itself ([`copies.py`](pipeline/copies.py)), because their servers are slow for a whole list. The rest get the icon of their category.
- **A small server only for receipts.** The tax office has a [documented way](https://tap.suf.purs.gov.rs/help/view/1307279411/Скенирање-рачуна-са-JSON-одговором/sr-Cyrl-RS) to get a receipt as JSON, but it does not work from the browser of another site. [`api/racun.py`](api/racun.py) accepts only links to a receipt, and leaves out the cashier and the buyer. Everything else on the site is static.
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

To read receipts on a public site, deploy this folder to Vercel (it takes only `api/racun.py`), set `SITE` there to the address of the site, and set the repository variable `READER` on GitHub to the address of the function.

Tests:

```
python tests/test_pipeline.py
node --test tests/*.test.mjs
```

## Limits

- Receipts need the small server, which runs on Vercel. A copy of the site without it shows everything else, and only the sample receipt.
- dm, Univerexport and Metro shorten names on receipts a lot, so most of their items have to be picked by hand the first time. PerSu was added without a real receipt to try.
- Products that a chain no longer sells are not recognised on older receipts.
- Before 24 December 2026 there is one check per month, so a sale that started and ended between two checks is not seen.
- Some chains keep a long clearance in the price list. Its price is the usual one for that store, so the saving counts as 0% even when no other store is cheaper. The product page says when that is the case.
- The price in a particular shop can differ from the list, and the lists do not say when a price needs a loyalty card.
- The basic basket takes the cheapest product of each kind, whatever the brand or quality. Products are recognised by name, so some are missed.
- Two chains are left out: Lilly published almost no current prices, and Kengur publishes a separate list for each shop.

A verdict says what the price was, not why.

---

## Na srpskom

**Precrtano** proverava da li je akcija stvarno akcija. Akcijsku cenu ne poredi sa precrtanom, nego sa onom koju je ista prodavnica naplaćivala prethodnih meseci. Uz to pokazuje istoriju cene, gde je proizvod najjeftiniji i u kojoj prodavnici cela korpa košta najmanje. Kad skeniraš QR kod sa fiskalnog računa, poredi naplaćene cene sa zvaničnim cenovnikom za taj dan. Računi ostaju samo u tvom browseru. [Otvori sajt](https://pexa420.github.io/precrtano/).

Podaci su zvanični cenovnici trgovaca sa [Portala otvorenih podataka](https://data.gov.rs/). Sajt nije povezan ni sa jednim trgovcem. Cena na polici je merodavna.

## License

Code: [MIT](LICENSE). Font: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License. QR reader: zxing-wasm, [MIT](site/zxing/LICENSE), built from zxing-cpp, [Apache 2.0](site/zxing/LICENSE-zxing-cpp). Pictures: volunteers of Open Food Facts, Open Beauty Facts, Open Products Facts and Open Pet Food Facts, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Price data: retailers' price lists from [data.gov.rs](https://data.gov.rs/), under the licence stated there.
