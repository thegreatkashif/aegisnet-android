import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0, "server")
from monitor import Monitor


def row(n):
    return json.dumps(dict(event_type="alert", timestamp="2026-10-11T10:00:00+0530",
                           src_ip="192.0.2.1", dest_ip="192.0.2.2", payload="private",
                           alert=dict(signature=str(n), severity=1))) + "\n"


class MonitorTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.p = Path(tmp.name)/"log"
        self.db = Path(tmp.name)/"db"
        self.m = Monitor(self.p, self.db)
        self.addCleanup(lambda: self.m.db.close())

    def load(self):
        self.m.scan()
        return json.loads(self.m.snapshot(None))

    def test_append_rotate_resume(self):
        self.p.write_text(row(1)+row(2)[:-1])
        first = self.load()
        self.assertEqual(len(first["eve"].splitlines()), 1)
        self.assertNotIn("private", first["eve"])
        self.assertNotIn("eve", json.loads(self.m.snapshot(first["version"])))
        with self.p.open("a") as out:
            out.write("\n{bad}\n"+row(2))
        second = self.load()
        self.assertEqual(second["bad"], 1)
        self.assertEqual(len(second["eve"].splitlines()), 2)
        self.m.db.close()
        self.m = Monitor(self.p, self.db)
        self.assertEqual(self.load()["version"], second["version"])
        self.p.write_text(row(3))
        self.assertEqual(len(self.load()["eve"].splitlines()), 3)
        self.p.rename(self.p.with_suffix(".old"))
        self.p.write_text(row(4))
        self.assertEqual(len(self.load()["eve"].splitlines()), 4)

    def test_window(self):
        self.p.write_text("".join(row(n) for n in range(2010)))
        result = self.load()
        self.assertEqual(len(result["eve"].splitlines()), 2000)
        self.assertEqual(json.loads(result["eve"].splitlines()[0])["alert"]["signature"], "2009")


if __name__ == "__main__":
    unittest.main()
