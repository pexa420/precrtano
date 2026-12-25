"""Serves site/ and reads fiscal receipts. The tax office does not let pages of other sites read a receipt, so this does it for them.

Nothing about a receipt is written down, and only what the page needs is passed on: not the cashier and not the buyer.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote

OFFICE = 'https://suf.purs.gov.rs/v/?vl='


def code_in(text):
    """The receipt's code from the text of its QR code, None if it is anything else. The address is always ours, never the visitor's."""
    found = re.fullmatch(r'https?://suf\.purs\.gov\.rs/v/?\?vl=([A-Za-z0-9+/=%]{200,3000})', text.strip())
    code = unquote(found[1]) if found else ''
    return code if re.fullmatch(r'[A-Za-z0-9+/]+={0,2}', code) else None


def short(raw):
    asked, result = raw['invoiceRequest'], raw['invoiceResult']
    return {
        'tax': asked['taxId'], 'store': asked['businessName'], 'place': asked['locationName'],
        'time': result['sdcTime'], 'total': result['totalAmount'],
        'sale': asked['transactionType'] == 0 and asked['invoiceType'] == 0,  # not a refund, a copy or a training receipt
        'items': [{'name': i['name'], 'gtin': i.get('gtin') or '', 'quantity': i['quantity'], 'price': i['unitPrice'], 'total': i['totalPrice']} for i in asked['items'] or []],
    }


def receipt(text):
    """(status, answer) for the text of a QR code."""
    code = code_in(text)
    if not code:
        return 400, {'error': 'code'}
    request = urllib.request.Request(OFFICE + quote(code, safe=''), headers={'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; precrtano)'})
    try:
        with urllib.request.urlopen(request, timeout=20) as answer:
            return 200, short(json.load(answer))
    except urllib.error.HTTPError as e:
        return (400, {'error': 'code'}) if e.code == 400 else (502, {'error': 'office'})
    except (OSError, ValueError, KeyError, TypeError):
        return 502, {'error': 'office'}


class Handler(SimpleHTTPRequestHandler):
    # Windows can have other types for these in its registry, and the browser then refuses to run them.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wasm': 'application/wasm'}

    def do_POST(self):
        length = self.headers.get('Content-Length', '')
        if self.path != '/racun' or not length.isdigit() or int(length) > 4000:
            self.close_connection = True
            return self.send_error(404 if self.path != '/racun' else 413)
        status, answer = receipt(self.rfile.read(int(length)).decode('utf-8', 'replace'))
        body = json.dumps(answer, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8824
    print(f'http://localhost:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=Path(__file__).parent / 'site')).serve_forever()
