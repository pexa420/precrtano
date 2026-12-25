"""One product comes with up to forty differently shortened names. These functions make one readable name and find the amount."""
import re
import unicodedata
from collections import Counter

TO_LATIN = dict(zip('абвгдђежзијклљмнњопрстћуфхцчџшАБВГДЂЕЖЗИЈКЛЉМНЊОПРСТЋУФХЦЧЏШ',
                    'a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š A B V G D Đ E Ž Z I J K L Lj M N Nj O P R S T Ć U F H C Č Dž Š'.split()))
AMOUNT = re.compile(r'(?<![\d,.])(?:(\d{1,2})\s?[x*]\s?)?(\d{1,4}(?:[.,]\d{1,3})?)\s?(kg|gr|g|ml|cl|dl|lit|l)(?![a-zčćžšđ\d])', re.I)
TO_BASE = {'kg': (1, 'kg'), 'g': (.001, 'kg'), 'gr': (.001, 'kg'), 'l': (1, 'l'), 'lit': (1, 'l'), 'dl': (.1, 'l'), 'cl': (.01, 'l'), 'ml': (.001, 'l')}


def latin(text):
    return ''.join(TO_LATIN.get(c, c) for c in text)


def key(name):
    """What stays of a name when it is compared with a receipt. The same function is in site/receipt.js."""
    plain = unicodedata.normalize('NFD', name.upper().replace('Đ', 'D'))
    return re.sub(r'[^A-Z0-9]+', ' ', re.sub('[\u0300-\u036f]', '', plain)).strip()


def amount(name):
    """'Voda 6x1.5L' -> (9.0, 'l'); None when the name does not say."""
    found = set(AMOUNT.findall(name))
    if len(found) != 1:
        return None
    times, number, unit = found.pop()
    factor, base = TO_BASE[unit.lower()]
    value = round(float(number.replace(',', '.')) * int(times or 1) * factor, 4)
    return (value, base) if 0.001 <= value <= 50 else None


def common_amount(names):
    votes = Counter(a for a in map(amount, names) if a)
    return votes.most_common(1)[0][0] if votes else (0, '')


def tidy(name, brand=''):
    """'KEKS PLAZMA 300G ' -> 'Keks Plazma 300 g'"""
    name = re.sub(r'\s+', ' ', re.sub(r'^[*+#.\s]+|[*#\s]+$|\b\d+#', ' ', name.replace('"', ' '))).strip()
    letters = [c for c in name if c.isalpha()]
    if sum(c.isupper() for c in letters) > len(letters) * .6 or name[:1].islower():
        brands = {w.lower() for w in re.findall(r'\w{3,}', brand)}
        name = ' '.join(w.capitalize() if w.strip('.,()').lower() in brands else w.lower() for w in name.split())
    name = re.sub(r'(\d)\s?(kg|gr|g|ml|cl|dl|lit|l)\b\.?', lambda m: f"{m[1]} {'g' if m[2].lower() == 'gr' else 'l' if m[2].lower() == 'lit' else m[2].lower()}", name, flags=re.I)
    return name[:1].upper() + name[1:]


def best(candidates):
    """Of [(name, brand)], the one easiest to read: normal letters, our letters, words that are not cut short."""
    def score(c):
        name = c[0]
        letters = [x for x in name if x.isalpha()] or ['x']
        return ((sum(x.isupper() for x in letters) < len(letters) * .6) * 3 + any(x in 'čćžšđČĆŽŠĐ' for x in name) * 2
                + (amount(name) is not None) * 2 - bool(re.search(r'\b0\d\d', name)) * 2
                - len(re.findall(r'[a-zčćžšđ]\.', name, re.I)) - bool(re.search(r'[*#+@/]', name)) + min(len(name), 45) / 15 - max(0, len(name) - 60) / 10)
    name, brand = max(candidates, key=lambda c: (score(c), c))
    return tidy(name, brand)
