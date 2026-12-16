import http.client
import ssl
import os
import unittest
import time
import subprocess
import tempfile
from pathlib import Path


class FeedTest(unittest.TestCase):
    def test_https(self):
        with tempfile.TemporaryDirectory() as tmp:
            key, cert, source = [str(Path(tmp)/n) for n in ("key", "cert", "events")]
            subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                            "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=localhost",
                            "-addext", "subjectAltName=IP:127.0.0.1"], check=True, stderr=subprocess.DEVNULL)
            Path(source).write_bytes(b'{"event_type":"test"}')
            env = dict(os.environ, AEGIS_KEY=key, AEGIS_CERT=cert, AEGIS_FILE=source,
                       AEGIS_SNAPSHOT="1", AEGIS_TOKEN="a"*32, AEGIS_BIND="127.0.0.1", AEGIS_PORT="18443")
            proc = subprocess.Popen(["python3", "server/feed.py"], env=env)
            try:
                context = ssl.create_default_context(cafile=cert)
                def get(token="", path="/snapshot", method="GET", **kwargs):
                    conn = http.client.HTTPSConnection("127.0.0.1", 18443, context=context, timeout=3)
                    conn.request(method, path, headers={"Authorization":"Bearer "+token, **kwargs})
                    res = conn.getresponse()
                    return res.status, res.read()
                for _ in range(50):
                    try:
                        self.assertEqual(get()[0], 401)
                        break
                    except ConnectionRefusedError:
                        time.sleep(.05)
                token = env["AEGIS_TOKEN"]
                self.assertEqual(get(method="OPTIONS")[0], 204)
                self.assertEqual(get(token, "/")[0], 404)
                self.assertEqual(get(token, Origin="https://example.org")[0], 403)
                self.assertEqual(get(token), (200, Path(source).read_bytes()))
                Path(source).write_bytes(b"x"*(8388608+1))
                self.assertEqual(get(token)[0], 413)
            finally:
                proc.terminate()
                proc.wait()


if __name__ == "__main__":
    unittest.main()
