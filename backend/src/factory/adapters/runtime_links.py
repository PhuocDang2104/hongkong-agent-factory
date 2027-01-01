"""A bounded lookup for committed run receipts. No prompts, raw session IDs or URLs on disk."""
import sqlite3
from contextlib import closing
from pathlib import Path
from time import time
from urllib.parse import urlsplit
import re


class RuntimeLinks:
    def __init__(self, url, environment, directory=Path("/var/lib/pa-agents")):
        parts = urlsplit(url)
        if (parts.scheme != "https" or not parts.hostname or parts.username is not None
                or parts.query or parts.fragment or not re.fullmatch(r"/project/[a-zA-Z0-9_-]+/traces", parts.path)):
            raise ValueError("Invalid dashboard URL")
        self.url = url
        self.path = directory / f"runtime-{environment}.sqlite3"
        with closing(self.connect()) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS link(
                run TEXT PRIMARY KEY, agent TEXT, trace TEXT, parent TEXT, created INTEGER)""")
            db.execute("CREATE INDEX IF NOT EXISTS by_date ON link(created)")

    def connect(self):
        return sqlite3.connect(self.path, timeout=0.15)

    def remember(self, run, agent, trace, parent):
        with closing(self.connect()) as db, db:
            db.execute("INSERT OR IGNORE INTO link VALUES (?,?,?,?,?)", (run, agent, trace, parent, int(time())))
            if db.execute("SELECT count(*) FROM link").fetchone()[0] > 50000:
                db.execute("DELETE FROM link WHERE run IN (SELECT run FROM link ORDER BY created LIMIT 1000)")

    def parent(self, run, agent):
        with closing(self.connect()) as db:
            row = db.execute("SELECT trace,parent FROM link WHERE run=? AND agent=?", (run, agent)).fetchone()
            return {"trace_id": row[0], "parent_span_id": row[1]} if row else None

    def lookup(self, runs):
        with closing(self.connect()) as db:
            return dict(db.execute("SELECT run,trace FROM link WHERE run IN (" +
                                   ",".join("?" for _ in runs) + ")", runs)) if runs else {}
