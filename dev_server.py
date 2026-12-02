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
        if path != "/" and path.endswith("/"):  # trailingSlash: false
            self.send_response(308)
            self.send_header("Location", urlunsplit(("", "", path.rstrip("/"), parts.query, parts.fragment)))
            self.end_headers()
            return False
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
        if not os.path.exists(self.translate_path(self.path)):
            self._send_404()
            return False
        return True

    def _send_404(self):
        body = open(os.path.join(ROOT, "404.html"), "rb").read()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        if self._route():
            super().do_GET()

    def do_HEAD(self):
        if self._route():
            super().do_HEAD()

    def do_POST(self):
        # Métricas (/api/track) só funcionam no Vercel; aqui o envio é aceito e descartado.
        if self.path.startswith("/api/"):
            self.send_response(204)
            self.end_headers()
        else:
            self.send_error(405)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5500
    http.server.ThreadingHTTPServer(("", port), CleanUrlHandler).serve_forever()
