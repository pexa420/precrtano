"""The whole site on this computer: the files of site/, and the reader of receipts from api/racun.py."""
import re
import sys
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from api.racun import handler

PICTURES = Path(__file__).parent / 'data/pictures.zip'


class Handler(handler, SimpleHTTPRequestHandler):
    # Windows can have other types for these in its registry, and the browser then refuses to run them.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json'}

    def do_GET(self):
        # Small pictures come straight from the zip, so that there are not thousands of files on the disk.
        found = re.fullmatch(r'/i/([\w-]+\.webp)', self.path)
        if not found:
            return super().do_GET()
        try:
            with zipfile.ZipFile(PICTURES) as file:
                picture = file.read(found[1])
        except (OSError, KeyError):
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', 'image/webp')
        self.send_header('Content-Length', str(len(picture)))
        self.end_headers()
        self.wfile.write(picture)

    def do_POST(self):
        if self.path == '/api/racun':
            return super().do_POST()
        self.close_connection = True
        self.send_error(404)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8824
    print(f'http://localhost:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=Path(__file__).parent / 'site')).serve_forever()
