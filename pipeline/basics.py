"""The basic basket: things everybody buys, of any brand. In every store it takes the cheapest product that fits.

(name, amount, unit, category, the name must contain, the name must not contain). Amount 0: sold by weight or by the piece; the price
is per kilogram, also when the package holds another amount.
"""
import re
from statistics import median

# Baskets saved in browsers point at the position in this list: add new ones at the end.
BASICS = [
    ('Mleko (1 l)', 1, 'l', 1, r'\bmleko', r'kisel|kokos|soj|bad|ovs|laktoz|čok|cok|jagod|kakao|vanil|prah|kondenz|junior|koz|protein'),
    ('Jogurt', 1, 'kl', 1, r'jogurt', r'voć|voc|jagod|bresk|vanil|šum|sum|grč|grc|protein|ovč|ovc|koz|laktoz|višn|visn|borov|bio'),
    ('Pavlaka', .4, 'kl', 1, r'pavlak', r'slatk|kuvan|kuhin|biljn|laktoz'),
    ('Jaja (10 kom)', 0, 'kom', 1, r'\bjaj[ae]\b.*(\b10 ?/ ?1\b|\b1 ?/ ?10\b|\b10 ?kom)|\b10 ?/ ?1\b.*\bjaj[ae]\b', r'prepel|čok|cok|kinder|boj|posud|kutij'),
    ('Brašno T-500', 1, 'kg', 13, r'bra[sš]no.*500|500.*bra[sš]no', r'glut|integ|kukur|raž|raz|heljd|ovs|speltin'),
    ('Šećer', 1, 'kg', 12, r'\b[sš]e[cć]er\b', r'prah|vanil|sme[dđ]|trš|trs|kokos|žut|zut|brez|fruk|kocka|bombon|preliv|braon|žel|zel'),
    ('Suncokretovo ulje', 1, 'l', 15, r'\bulje', r'maslin|repic|repi|kokos|palm|kukur|susam|bundev|motor|biljno.*soj|sojin|lan|pomace|olive|omega|vit|laven|bade|kosti|šampon|sampon|arg'),
    ('So', 1, 'kg', 18, r'\bso\b', r'himal|kupk|nitrit|ma[sš]in|sudov|tablet|kala|nogu|ribl|crn|dimlj'),
    ('Pirinač', 1, 'kg', 17, r'pirina[cč]|\bri[zž]a\b', r'bra[sš]n|integ|basm|jasm|crn|divlj|glazir|jela|sushi|suši|risot|napit|kuvan'),
    ('Testenina', .4, 'kg', 14, r'[sš]pag|makaron|fusil|pene|penne|testen|spiral', r'integ|glut|jaj|sos|bolon|carb|proteinsk'),
    ('Mlevena kafa', .2, 'kg', 2, r'kaf', r'instant|nes|zrn|espr|bez kof|beskof|kapsul|cigur|zamen|napit|3u1|2u1|decaf|kakao|slanut|leblebij|dodatak|krem|mleko|eis|ice|bazi|2x|umak|slad'),
    ('Pileći batak i karabatak', 0, 'kg', 8, r'pil.*batak', r'marin|dimlj|smrz|zam|bez kos|b/k|rolov|roštilj|rostilj|panir|gril|začin|zacin'),
    ('Krompir', 0, 'kg', 3, r'krompir', r'slad|batat|mlad|pomfr|crven|baby|bejbi|rend|pire|kuvan|jakn|mikro|začin|zacin'),
    ('Crni luk', 0, 'kg', 3, r'luk.*crni|crni.*luk|\bluk crn', r'mlad|crven|ljubi|šar|sar|sit|sečen|secen|beli'),
    ('Jabuke', 0, 'kg', 3, r'jabuk', r'čips|cips|suv|sok|pire|suš|sus|komad'),
    ('Banane', 0, 'kg', 3, r'banan', r'čips|cips|suv|baby|bejbi|bio|suš|sus'),
    ('Limun', 0, 'kg', 3, r'limun', r'limunsk|žut.*trav|trav|sok|tim|bio'),
    ('Paradajz', 0, 'kg', 3, r'paradajz', r'[cč]er|cher|cherry|sus|suš|pel|vol|šljiv|sljiv|mini|koktel|grozd|roz|pink|crn|žut|mlev|tikvic|paprik|mix|pelat|pasir'),
    ('Mineralna voda', 1.5, 'l', 2, r'voda|mineral|knjaz|rosa|minaq|vrnjci', r'limun|jabuk|arom|ukus|remix|sok|kokos|bre[sz]|pomor|grejp|kisel.*mle|malin|jagod|emotion|vitamin|instant|tonic|bebe'),
    ('Toalet papir (10 rolni)', 0, 'kom', 20, r'(toal|^tp\b).*\b10 ?/ ?1\b|\b10 ?/ ?1\b.*toal', r'mara|ubrus|salvet|vla[zž]|\bvl\b'),
]
# Second class, spoiled or almost expired: cheap, but not what the others are selling.
WORSE = re.compile(r'\d ?%\)?$|- ?\d0 ?%|sni[zž]en|nivel|\b[il]{2,3}[ .]?(k|klasa)?\b|\bnc\b|\bcall\b|oštećen|ostecen', re.I)
RULES = [(re.compile(must, re.I), re.compile(never, re.I)) for *_, must, never in BASICS]


def size(i, name, category, amount, unit):
    """How many basic amounts the product holds, usually 1. 0 when it is something else."""
    _, wanted, wanted_unit, wanted_category, *_ = BASICS[i]
    if wanted_category and category != wanted_category:
        return 0
    must, never = RULES[i]
    if not must.search(name) or never.search(name) or WORSE.search(name):
        return 0
    if wanted:
        if not amount and wanted == 1 and re.search(r'\b1/1\b', name):  # "1/1" is how shops write one kilogram or liter
            return 1
        right_unit = unit in ('kg', 'l') if wanted_unit == 'kl' else unit == wanted_unit
        return int(right_unit and wanted * .97 <= amount <= wanted * 1.26)
    if wanted_unit == 'kg':
        return (amount if unit == 'kg' and .4 <= amount <= 3 else 0) if amount else 1  # not a sack of ten kilograms
    return int(not amount)


def cheapest(offers):
    """offers: {store: [(price, product)]} -> {store: (price, product)}, without prices that cannot be for the same thing."""
    lowest = {store: min(found) for store, found in offers.items() if found}
    if not lowest:
        return {}
    middle = median(price for price, _ in lowest.values())
    kept = {store: [o for o in found if middle * .4 <= o[0] <= middle * 2.2] for store, found in offers.items()}
    return {store: min(found) for store, found in kept.items() if found}
