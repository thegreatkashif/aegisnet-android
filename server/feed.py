"""Serve one configured EVE snapshot over HTTPS. Standard library only."""
import hmac
import threading
from monitor import Monitor
import os
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ORIGIN = "https://appassets.androidplatform.net"
LIMIT = 8 * 1024 * 1024


class Feed(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(15)
        super().setup()

    def log_request(self, *args):
        pass

    def reply(self, code, body=b"", mime="application/x-ndjson"):
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", ORIGIN)
        self.send_header("Access-Control-Allow-Headers", "Authorization, Cache-Control, Pragma, X-Aegis-Version")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(204 if self.path in ("/snapshot", "/live") else 404)

    def do_GET(self):
        if self.path not in ("/snapshot", "/live"):
            return self.reply(404)
        if self.headers.get("Origin", ORIGIN) != ORIGIN:
            return self.reply(403)
        supplied = self.headers.get("Authorization", "").encode()
        if not hmac.compare_digest(supplied, self.server.authorization):
            return self.reply(401)
        if self.path == "/live":
            body = self.server.monitor.snapshot(self.headers.get("X-Aegis-Version"))
            if body is None:
                return self.reply(503)
            return self.reply(200, body, "application/json")
        if not self.server.snapshot_enabled:
            return self.reply(404)
        try:
            with self.server.source.open("rb") as stream:
                data = stream.read(LIMIT + 1)
        except OSError:
            return self.reply(503)
        if len(data) > LIMIT:
            return self.reply(413)
        self.reply(200, data)


def start():
    os.umask(0o077)
    token = os.environ["AEGIS_TOKEN"].strip()
    if len(token) < 32 or not token.isascii():
        raise ValueError("Set a random ASCII token of at least 32 characters")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(os.environ["AEGIS_CERT"], os.environ["AEGIS_KEY"])
    address = (os.getenv("AEGIS_BIND", "127.0.0.1"), int(os.getenv("AEGIS_PORT", "8443")))
    with ThreadingHTTPServer(address, Feed) as server:
        server.authorization = ("Bearer " + token).encode()
        server.source = Path(os.environ["AEGIS_FILE"]).resolve(strict=True)
        server.snapshot_enabled = os.getenv("AEGIS_SNAPSHOT", "0") == "1"
        server.monitor = Monitor(server.source, os.getenv("AEGIS_DB", ":memory:"), os.getenv("AEGIS_SAMPLE") == "1")
        worker = threading.Thread(target=server.monitor.run, daemon=True)
        worker.start()
        server.socket = ctx.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
        try:
            server.serve_forever()
        finally:
            server.monitor.stop.set()
            worker.join()
            server.monitor.db.close()


if __name__ == "__main__":
    start()
