"""Tiny dev server: serves the folder and accepts PNG snapshots at /shot for visual checks."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import base64, sys

ROOT = Path(__file__).resolve().parents[1]

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def do_POST(self):
        if self.path != '/shot':
            self.send_error(404); return
        n = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(n).decode()
        if ',' in body:
            body = body.split(',', 1)[1]
        (ROOT / '.shot.png').write_bytes(base64.b64decode(body))
        self.send_response(204)
        self.end_headers()

    def log_message(self, *a):
        pass

ThreadingHTTPServer(('127.0.0.1', 8766), H).serve_forever()
