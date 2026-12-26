"""The agent contains the approved objective and typed nodes, never a page snapshot or grant."""
import json
import sqlite3
from contextlib import contextmanager
from threading import RLock
from time import time

from factory.sovereign.recorder import Conflict


class SQLiteAutomationStore:
    def __init__(self, path):
        self.lock = RLock()
        self.db = sqlite3.connect(path, timeout=4, check_same_thread=False)
        with self.database() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS workflows (
                owner TEXT NOT NULL, project TEXT NOT NULL, version TEXT NOT NULL,
                created INTEGER NOT NULL, artifact TEXT NOT NULL, receipt TEXT,
                PRIMARY KEY(owner,project));
            CREATE TABLE IF NOT EXISTS claims (
                owner TEXT NOT NULL, project TEXT NOT NULL, request TEXT NOT NULL,
                run TEXT NOT NULL, created INTEGER NOT NULL, closed INTEGER NOT NULL,
                PRIMARY KEY(owner,request));
            """)

    @contextmanager
    def database(self):
        with self.lock, self.db:
            self.db.execute("BEGIN IMMEDIATE")
            yield self.db

    def save(self, owner, project, artifact):
        with self.database() as db:
            row = db.execute("SELECT version,artifact FROM workflows WHERE owner=? AND project=?",
                             (owner, project)).fetchone()
            if row:
                if row[0] != artifact["digest"]:
                    raise Conflict
                return json.loads(row[1])
            if db.execute("SELECT COUNT(*) FROM workflows WHERE owner=?", (owner,)).fetchone()[0] >= 48:
                raise ValueError("LIBRARY_FULL")
            db.execute("INSERT INTO workflows VALUES(?,?,?,?,?,NULL)",
                       (owner, project, artifact["digest"], int(time()), json.dumps(artifact, ensure_ascii=False)))
        return artifact

    def list(self, owner):
        with self.database() as db:
            return [json.loads(artifact) | {"last": json.loads(receipt) if receipt else None}
                    for artifact, receipt in db.execute(
                        "SELECT artifact,receipt FROM workflows WHERE owner=? ORDER BY created DESC,rowid DESC",
                        (owner,))]

    def get(self, owner, project, version):
        with self.database() as db:
            row = db.execute("SELECT artifact FROM workflows WHERE owner=? AND project=? AND version=?",
                             (owner, project, version)).fetchone()
            if not row:
                raise Conflict
            return json.loads(row[0])

    def remove(self, owner, project, version):
        with self.database() as db:
            if not db.execute("DELETE FROM workflows WHERE owner=? AND project=? AND version=?",
                              (owner, project, version)).rowcount:
                raise Conflict

    def claim(self, owner, project, version, request, run):
        with self.database() as db:
            now = int(time())
            db.execute("DELETE FROM claims WHERE created < ?", (now - 86400,))
            if not db.execute("SELECT 1 FROM workflows WHERE owner=? AND project=? AND version=?",
                              (owner, project, version)).fetchone():
                raise Conflict
            if not db.execute("INSERT OR IGNORE INTO claims VALUES(?,?,?,?,?,0)",
                              (owner, project, request, run, now)).rowcount:
                raise Conflict

    def finish(self, owner, project, run, receipt):
        with self.database() as db:
            if not db.execute("UPDATE claims SET closed=1 WHERE owner=? AND project=? AND run=? AND closed=0",
                              (owner, project, run)).rowcount:
                raise Conflict
            if not db.execute("UPDATE workflows SET receipt=? WHERE owner=? AND project=?",
                              (json.dumps(receipt), owner, project)).rowcount:
                raise Conflict
