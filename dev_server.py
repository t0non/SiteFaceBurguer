"""Servidor local que imita o Vercel com cleanUrls: /sobre serve sobre.html e /sobre.html redireciona para /sobre."""
import http.server
import os
import sys
from urllib.parse import urlsplit, urlunsplit

ROOT = os.path.dirname(os.path.abspath(__file__))


class CleanUrlHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def _route(self):
        parts = urlsplit(self.path)
        path = parts.path
        if path.endswith(".html"):
            clean = "/" if path == "/index.html" else path[:-5]
            self.send_response(308)
            self.send_header("Location", urlunsplit(("", "", clean, parts.query, parts.fragment)))
            self.end_headers()
            return False
        if path != "/" and "." not in os.path.basename(path):
            candidate = os.path.join(ROOT, path.lstrip("/") + ".html")
            if os.path.isfile(candidate):
                self.path = urlunsplit(("", "", path + ".html", parts.query, ""))
        return True

    def do_GET(self):
        if self._route():
            super().do_GET()

    def do_HEAD(self):
        if self._route():
            super().do_HEAD()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5500
    http.server.ThreadingHTTPServer(("", port), CleanUrlHandler).serve_forever()
