#!/usr/bin/env python3
"""Liefert das Repo unter dem Präfix /-bergabedokument-Messe/ aus, so wie GitHub Pages.

Aufruf:  python3 tools/serve.py [PORT]     (PORT 0 = freier Port, die Zeile PORT=<n> wird ausgegeben)
Header:  Cache-Control max-age=600 wie bei GitHub Pages, damit Cache-Fehler im Test sichtbar werden.
"""
import functools
import http.server
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PREFIX = "/-bergabedokument-Messe/"


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
        ".js": "text/javascript",
        ".woff2": "font/woff2",
        ".svg": "image/svg+xml",
    }

    def translate_path(self, path):
        sauber = path.split("?", 1)[0].split("#", 1)[0]
        if not sauber.startswith(PREFIX):
            return str(ROOT / "__nicht_vorhanden__")
        return super().translate_path("/" + sauber[len(PREFIX):])

    def end_headers(self):
        self.send_header("Cache-Control", "max-age=600")
        super().end_headers()

    def log_message(self, *args):
        pass


def main(argv):
    port = int(argv[0]) if argv else 8000
    handler = functools.partial(Handler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"PORT={server.server_address[1]}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main(sys.argv[1:])
