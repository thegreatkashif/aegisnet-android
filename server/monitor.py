"""Incrementally retain recent Suricata alerts, without packet or payload fields."""
import hashlib
import ipaddress
import json
import os
import sqlite3
import threading
import time
from datetime import datetime


def normalize(line):
    obj = json.loads(line)
    if obj["event_type"] != "alert":
        return None
    a = obj["alert"]
    name = a["signature"].strip()[:140]
    ts = datetime.fromisoformat(obj["timestamp"].replace("Z", "+00:00"))
    if not name or not ts.tzinfo:
        raise ValueError("Missing signature or time zone")
    src, dst = (str(ipaddress.ip_address(obj[k])) for k in ("src_ip", "dest_ip"))
    if "%" in src + dst:
        raise ValueError("Scoped address")
    port = int(obj.get("dest_port") or 0)
    level = int(a.get("severity") or 4)
    return dict(timestamp=ts.isoformat(), event_type="alert", src_ip=src, dest_ip=dst,
                proto=str(obj.get("proto") or "Unknown")[:12], dest_port=port if 0 < port <= 65535 else 0,
                alert=dict(signature=name, severity=level if level in (1, 2, 3) else 4))


class Monitor:
    def __init__(self, source, path, sample=False):
        self.source = source
        self.sample = sample
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.execute("CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, body TEXT)")
        self.db.execute("CREATE TABLE IF NOT EXISTS cursor (source TEXT, pos INTEGER, mark BLOB, bad INTEGER)")
        self.state = {"ready": False}
        self.lock = threading.Lock()
        self.stop = threading.Event()

    @staticmethod
    def mark(f, pos):
        f.seek(max(0, pos - 128))
        return f.read(min(pos, 128))

    def scan(self):
        with self.source.open("rb") as f, self.db:
            stat = os.fstat(f.fileno())
            identity = f"{stat.st_dev}:{stat.st_ino}"
            old = self.db.execute("SELECT * FROM cursor").fetchone()
            pos = bad = 0
            if old:
                bad = old[3]
                if old[0] == identity and stat.st_size >= old[1] and self.mark(f, old[1]) == old[2]:
                    pos = old[1]
            start = pos
            f.seek(pos)
            for _ in range(5000):
                if f.tell() - start >= 4*1024*1024:
                    break
                line = f.readline(1048577)
                if len(line) > 1048576:
                    while line and not line.endswith(b"\n"):
                        line = f.readline(65536)
                    bad += 1
                    pos = f.tell()
                    continue
                if not line.endswith(b"\n"):
                    break
                pos = f.tell()
                try:
                    obj = normalize(line)
                except (ValueError, TypeError, AttributeError, OverflowError, KeyError, RecursionError):
                    bad += 1
                    continue
                if obj:
                    digest = hashlib.sha256(line.rstrip()).hexdigest()
                    self.db.execute("INSERT OR IGNORE INTO events VALUES (?,?)", (digest, json.dumps(obj)))
            if not old or pos != start or old[0] != identity or start != old[1]:
                self.db.execute("DELETE FROM cursor")
                self.db.execute("INSERT INTO cursor VALUES (?,?,?,?)", (identity, pos, self.mark(f, pos), bad))
                self.db.execute("DELETE FROM events WHERE rowid NOT IN (SELECT rowid FROM events ORDER BY rowid DESC LIMIT 2000)")
            rows = self.db.execute("SELECT body FROM events ORDER BY rowid DESC LIMIT 2000")
            payload = "\n".join(r[0] for r in rows).encode()
            result = dict(ready=True, sample=self.sample, bad=bad, lag=max(0, stat.st_size-pos),
                          modified=int(stat.st_mtime*1000), checked=int(time.time()*1000),
                          version=hashlib.sha256(payload).hexdigest(), payload=payload)
        with self.lock:
            self.state = result

    def run(self):
        while not self.stop.is_set():
            try:
                self.scan()
            except (OSError, sqlite3.Error):
                with self.lock:
                    self.state = {"ready": False}
            self.stop.wait(1)

    def snapshot(self, version):
        with self.lock:
            state = self.state.copy()
        if not state["ready"]:
            return None
        payload = state.pop("payload")
        if version != state["version"]:
            state["eve"] = payload.decode()
        return json.dumps(state).encode()
