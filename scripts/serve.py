"""Preview server for _site/ that tells the browser not to cache anything.

Usage: python3 scripts/serve.py [port]   (default 8766; open http://127.0.0.1:PORT/)
"""
import functools
import http.server
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
handler = functools.partial(NoCache, directory="_site")
http.server.ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
