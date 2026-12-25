"""No raw prompts or source rows. A decision applies to exactly one tested version."""
import json
import sqlite3
from contextlib import contextmanager
from time import time

from factory.sovereign.recorder import Conflict


class SQLiteSkillStore:
    def __init__(self, path):
        self.path = path
        with self.database() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS execution_skills (
                owner TEXT NOT NULL, id TEXT NOT NULL, review TEXT NOT NULL, state TEXT NOT NULL,
                created INTEGER NOT NULL, artifact TEXT NOT NULL, PRIMARY KEY(owner,id)
            )""")

    @contextmanager
    def database(self):
        db = sqlite3.connect(self.path, timeout=3)
        try:
            with db:
                yield db
        finally:
            db.close()

    def stage(self, owner, key, review, record):
        now = int(time())
        with self.database() as db:
            db.execute("DELETE FROM execution_skills WHERE state != 'approve' AND created < ?", (now - 1800,))
            count, = db.execute("SELECT COUNT(*) FROM execution_skills WHERE owner=?", (owner,)).fetchone()
            if count >= 96:
                raise ValueError("SKILL_LIBRARY_FULL")
            db.execute("INSERT INTO execution_skills VALUES(?,?,?,'pending',?,?)",
                       (owner, key, review, now, json.dumps(record, ensure_ascii=False)))

    def decide(self, owner, key, review, status):
        if status not in ("approve", "reject"):
            raise Conflict
        with self.database() as db:
            result = db.execute("""UPDATE execution_skills SET state=?,
                artifact=CASE WHEN ?='reject' THEN '{}' ELSE artifact END
                WHERE owner=? AND id=? AND review=? AND
                ((state='pending' AND created >= ?) OR state=?)""",
                                (status, status, owner, key, review, int(time()) - 1800, status))
            if not result.rowcount:
                raise Conflict

    def approved(self, owner, key):
        with self.database() as db:
            row = db.execute("SELECT artifact FROM execution_skills WHERE owner=? AND id=? AND state='approve'",
                             (owner, key)).fetchone()
            if not row:
                raise Conflict
            return json.loads(row[0])

    def list_approved(self, owner):
        with self.database() as db:
            return [json.loads(row[0]) for row in db.execute(
                "SELECT artifact FROM execution_skills WHERE owner=? AND state='approve' ORDER BY created DESC",
                (owner,))]
