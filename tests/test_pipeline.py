import gzip
import os
import sys
import tempfile
import unittest
import zipfile
from datetime import date, timedelta
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest.mock import patch
from urllib.error import HTTPError

sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent.parent / 'pipeline')]
from api import racun
from basics import BASICS, cheapest, size
from ingest import barcode, changes, day, number
import log
from log import Price
from names import amount, best, key, latin, tidy
from pictures import pictures
from server import Handler
from verdict import judge

D = date
SEP, OCT, NOV, DEC, TODAY = D(2026, 9, 1), D(2026, 10, 1), D(2026, 11, 1), D(2026, 12, 1), D(2026, 12, 24)
CHECKS = [SEP, OCT, NOV, DEC, TODAY]


def plain(when, regular):
    return Price(when, regular, 0, None, None)


class Verdict(unittest.TestCase):
    def check(self, prices, checks=CHECKS):
        return judge(prices, checks, TODAY)

    def sale(self, regular, sale, start=D(2026, 12, 20), end=D(2026, 12, 31), day=TODAY):
        return Price(day, regular, sale, start, end)

    def test_never_this_cheap(self):
        self.assertEqual(self.check([plain(SEP, 100), self.sale(100, 70)]), ('lowest', 100, 4, 0))

    def test_as_cheap_as_in_october(self):
        october = Price(OCT, 100, 70, D(2026, 9, 28), D(2026, 10, 10))
        self.assertEqual(self.check([plain(SEP, 100), october, self.sale(100, 70)]), ('repeats', 100, 4, 1))

    def test_the_same_sale_renewed_every_month(self):
        rows = [Price(d, 122.59, 20, d - timedelta(5), d + timedelta(5)) for d in CHECKS[:4]]
        self.assertEqual(self.check([*rows, self.sale(122.59, 20)]), ('same', 20, 4, 4))

    def test_regular_price_raised_just_before(self):
        self.assertEqual(self.check([plain(SEP, 100), self.sale(150, 100)])[0], 'same')
        self.assertEqual(self.check([plain(SEP, 100), self.sale(200, 120)])[0], 'dearer')

    def test_days_of_the_sale_itself_do_not_count_as_before(self):
        self.assertEqual(self.check([plain(SEP, 100), self.sale(100, 60, start=D(2026, 11, 28), day=DEC)]), ('lowest', 100, 3, 0))

    def test_no_end(self):
        self.assertEqual(self.check([self.sale(199, 189, start=D(2026, 7, 1), end=D(9999, 12, 31), day=SEP)])[0], 'permanent')

    def test_too_little_is_known(self):
        self.assertEqual(self.check([plain(DEC, 100), self.sale(100, 70)])[0], 'new')

    def test_a_week_counts_once_no_matter_how_often_it_was_checked(self):
        daily = [D(2026, 12, 7) + timedelta(i) for i in range(7)]
        prices = [plain(SEP, 100), plain(D(2026, 12, 7), 50), self.sale(100, 80)]
        self.assertEqual(self.check(prices, [SEP, OCT, NOV, DEC, *daily, TODAY])[1:], (100, 5, 0))

    def test_sale_that_ran_out_is_not_a_sale(self):
        old = Price(DEC, 100, 50, D(2026, 11, 28), D(2026, 12, 5))
        self.assertEqual((old.paid(DEC), old.paid(D(2026, 12, 6))), (50, 100))


class Pictures(unittest.TestCase):
    def test_only_our_products_with_a_picture(self):
        image = 'https://images.openfoodfacts.org/images/products/544/900/005/1981/front_en.97.200.jpg'
        rows = ['code\tname\timage_small_url\n', f'05449000051981\t"Cola\t{image}\n', f'111\tOther\t{image}\n', '222\tNo picture\t\n', '222\tStrange address\thttps://primer.rs/a.jpg\n', '222\n']
        self.assertEqual(pictures(rows, {'5449000051981', '222'}), {'5449000051981': 'food/544/900/005/1981/front_en.97'})

    def test_the_short_form_is_kept_only_when_the_site_can_make_the_address_again(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(log, 'DATA', Path(folder)):
            self.assertEqual(log.pictures(), {})
            text = '80785385,food/000/008/078/5385/front_en.50\n3065890104440,petfood/306/589/010/4440/front_de.3\n80785385123,food/807/853/85/front_en.1\n'
            (Path(folder) / 'pictures.csv.gz').write_bytes(gzip.compress(text.encode()))
            self.assertEqual(log.pictures(), {'80785385': 'fen.50', '3065890104440': 'ede.3'})
            with zipfile.ZipFile(Path(folder) / 'pictures.zip', 'w') as file:
                file.writestr('80785385.webp', b'picture')
            self.assertEqual(log.pictures(), {'80785385': 'Fen.50', '3065890104440': 'ede.3'})


class Reading(unittest.TestCase):
    def test_numbers_and_days_as_stores_write_them(self):
        self.assertEqual([number(x) for x in ('219.90', '1.234,50', '379', '', '\0', '0.00')], [219.9, 1234.5, 379, 0, 0, 0])
        self.assertEqual([day(x) for x in ('01-09-2026', '2026-09-01', '\0', '')], [SEP, SEP, None, None])

    def test_barcodes(self):
        self.assertEqual(barcode('8600043034356'), '8600043034356')
        self.assertEqual(barcode('"0000042113164"'), '42113164')  # the short code with zeros in front
        for made_up in ('0000000117793', '2502390000762', '8600043034357', '0000000000000', ''):
            self.assertIsNone(barcode(made_up), made_up)

    def test_only_changes_are_kept(self):
        lists = {SEP: {'a': plain(SEP, 10), 'b': plain(SEP, 5)}, OCT: {'a': plain(OCT, 10), 'b': plain(OCT, 6)}, NOV: {'a': plain(NOV, 10)}}
        rows, days = changes(lists, {}, [])
        self.assertEqual([(p, r.day, r.regular) for p, r in rows], [('a', SEP, 10), ('b', SEP, 5), ('b', OCT, 6), ('b', NOV, 0)])
        self.assertEqual(days, [SEP, OCT, NOV])

    def test_a_list_cut_short_is_ignored(self):
        last = {str(i): plain(SEP, 10) for i in range(10)}
        self.assertEqual(changes({OCT: {'1': plain(OCT, 99)}}, last, [SEP]), ([], []))

    def test_a_day_already_read_is_not_read_again(self):
        self.assertEqual(changes({SEP: {'a': plain(SEP, 1)}}, {}, [SEP]), ([], []))


class Names(unittest.TestCase):
    def test_amount(self):
        cases = {'Voda 6x1.5L': (9, 'l'), 'KEKS PLAZMA 300G': (.3, 'kg'), 'Mleko 2,8% 1l': (1, 'l'), 'Limun, 750 g 750 g': (.75, 'kg'),
                 'Salvete 33x33': None, 'Sok 0,2L 10/1': (.2, 'l'), 'Preliv 270/300G': (.3, 'kg'), 'Čips 40g + 40ml': None}
        for name, expected in cases.items():
            self.assertEqual(amount(name), expected, name)

    def test_readable(self):
        self.assertEqual(tidy('KEKS  PLAZMA 300GR*', 'PLAZMA'), 'Keks Plazma 300 g')
        self.assertEqual(latin('Кенгур Љубичица'), 'Kengur Ljubičica')
        self.assertEqual(best([('PRELIV MEXIC.DIJ.270G', ''), ('Salatni preliv Mexicana Dijamant 270g', ''), ('MEXICANA 300G', '')]), 'Salatni preliv Mexicana Dijamant 270 g')


class Basket(unittest.TestCase):
    def fits(self, name, category):
        return [BASICS[i][0] for i in range(len(BASICS)) if size(i, name, category, *(amount(name) or (0, '')))]

    def test_what_belongs(self):
        self.assertEqual(self.fits('Mleko Dugotrajno 2,8% mm 1 l', 1), ['Mleko (1 l)'])
        self.assertEqual(self.fits('Šećer Kristal Sunoco 1/1', 12), ['Šećer'])
        self.assertEqual(self.fits('Jabuka gala', 3), ['Jabuke'])

    def test_what_does_not(self):
        for name, category in (('Mleko čokoladno 1 l', 1), ('1 l Fine Life sampon-arg.ulje', 15), ('Papir za pecenje 10/1', 20), ('Banana II klasa', 3),
                               ('Pov krompir beli -50%', 3), ('Krompir beli 10 kg', 3), ('Mleko 1 l', 21)):
            self.assertEqual(self.fits(name, category), [], name)

    def test_price_of_one_egg_is_not_the_price_of_ten(self):
        self.assertEqual(cheapest({0: [(16.9, 'a'), (180, 'b')], 1: [(170, 'c')], 2: [(190, 'd')]}), {0: (180, 'b'), 1: (170, 'c'), 2: (190, 'd')})


class Receipt(unittest.TestCase):
    CODE = 'A0ZU' * 60 + 'QQ=='

    def test_names_are_compared_like_in_the_browser(self):
        self.assertEqual([key(n) for n in ('Čajna  kob. ĐURĐEVAK 100g', 'KESA 30/1 KOM', ' šećer,žuti-1kg ')], ['CAJNA KOB DURDEVAK 100G', 'KESA 30 1 KOM', 'SECER ZUTI 1KG'])

    def test_only_a_receipt_of_the_tax_office_is_opened(self):
        good = f'https://suf.purs.gov.rs/v/?vl={self.CODE}'
        self.assertEqual([racun.code_in(good), racun.code_in(good.replace('==', '%3D%3D') + '\n')], [self.CODE] * 2)
        for bad in ('', self.CODE, 'https://primer.rs/v/?vl=' + self.CODE, 'https://suf.purs.gov.rs.primer.rs/v/?vl=' + self.CODE, good + '&x=1', good + '%0d%0aHost:x', 'https://suf.purs.gov.rs/v/?vl=QUJD'):
            self.assertIsNone(racun.code_in(bad), bad)

    def test_cashier_and_buyer_are_not_passed_on(self):
        raw = {'invoiceRequest': {'taxId': '1', 'businessName': 'S', 'locationName': '1-S', 'cashier': 'Pera', 'buyer': '10:123', 'transactionType': 0, 'invoiceType': 0,
                                  'items': [{'name': 'Hleb', 'quantity': 2, 'unitPrice': 5, 'totalPrice': 10}]}, 'invoiceResult': {'sdcTime': 'T', 'totalAmount': 10}}
        answer = racun.short(raw)
        self.assertEqual(answer['items'], [{'name': 'Hleb', 'gtin': '', 'quantity': 2, 'price': 5, 'total': 10}])
        self.assertNotRegex(str(answer), 'Pera|10:123')
        raw['invoiceRequest']['transactionType'] = 1
        self.assertFalse(racun.short(raw)['sale'])

    def test_office_that_refuses_or_is_down(self):
        link = f'https://suf.purs.gov.rs/v/?vl={self.CODE}'
        for error, status in ((HTTPError('', 400, '', {}, None), 400), (HTTPError('', 500, '', {}, None), 502), (TimeoutError(), 502)):
            with patch('urllib.request.urlopen', side_effect=error):
                self.assertEqual(racun.receipt(link)[0], status)

    def test_server(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        Thread(target=server.serve_forever, daemon=True).start()
        def post(path, body):
            line = HTTPConnection('127.0.0.1', server.server_port, timeout=5)
            line.request('POST', path, body)
            answer = line.getresponse()
            answer.read()
            line.close()
            return answer.status, answer.headers['Access-Control-Allow-Origin']
        with patch.object(Handler, 'log_message'), patch.dict('os.environ', {'SITE': 'https://name.github.io'}):
            self.assertEqual(post('/api/racun', 'https://example.com'), (400, 'https://name.github.io'))
            self.assertEqual(post('/api/racun', 'x' * 4001)[0], 413)
            self.assertEqual(post('/other', '')[0], 404)
        with patch.object(Handler, 'log_message'), patch.dict('os.environ'):
            os.environ.pop('SITE', None)
            self.assertEqual(post('/api/racun', 'x'), (400, None))
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    unittest.main()
