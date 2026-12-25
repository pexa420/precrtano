"""The whole site on this computer: the files of site/, and the reader of receipts from api/racun.py."""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from api.racun import handler


class Handler(handler, SimpleHTTPRequestHandler):
    # Windows can have other types for these in its registry, and the browser then refuses to run them.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json'}

    def do_POST(self):
        if self.path == '/api/racun':
            return super().do_POST()
        self.close_connection = True
        self.send_error(404)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8824
    print(f'http://localhost:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=Path(__file__).parent / 'site')).serve_forever()
