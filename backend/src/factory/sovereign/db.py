"""Scoped transactions shared by the API and the three isolated worker roles."""

import os
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from factory.domain.errors import require
from factory.domain.workflow import digest

ACTOR = dict(tenant="bank-a", team="procurement", user="demo", role="operator", permissions=["*"])


def uid():
    return str(uuid4())


def now():
    return datetime.now(timezone.utc)


def dsn():
    return Path(os.environ["ATOMS_TEST_DSN_FILE"]).read_text().strip()


@contextmanager
def transaction(scope, *, write=True):
    with psycopg.connect(dsn(), row_factory=dict_row, prepare_threshold=0, connect_timeout=4) as conn:
        conn.execute("SET LOCAL lock_timeout = '15s'")
        for name, value in (("tenant", "tenant"), ("team", "team"), ("user_id", "user"), ("role", "role")):
            conn.execute("SELECT set_config(%s,%s,true)", ("af." + name, scope[value]))
        identity = [scope[k] for k in ("tenant", "team", "user", "role")]
        conn.execute("SELECT set_config('af.thread_prefix',%s,true)", (digest(identity) + ":",))
        if write:
            conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,42))", (scope["tenant"],))
        yield Store(conn, scope)


class Store:
    def __init__(self, conn, scope):
        self.conn, self.scope = conn, scope

    def can(self, action):
        grants = self.scope["permissions"]
        return ("*" in grants or action in grants) and not self.find("grant", action).get("denied")

    def thread(self, category, key):
        identity = [self.scope[k] for k in ("tenant", "team", "user", "role")]
        return {"configurable": {"thread_id": digest(identity) + ":" + category + ":" + key},
                "recursion_limit": 90, "max_concurrency": 4}

    def find(self, kind, key):
        row = self.conn.execute("SELECT payload FROM af_record WHERE kind=%s AND id=%s",
                                (kind, key)).fetchone()
        return row["payload"] if row else {}

    def get(self, kind, key):
        item = self.find(kind, key)
        require(item, "NOT_FOUND", 404)
        return item

    def all(self, kind, limit=None):
        rows = self.conn.execute(
            "SELECT payload FROM af_record WHERE kind=%s ORDER BY touched DESC LIMIT %s", (kind, limit))
        return [row["payload"] for row in rows]

    def recent_runs(self, visible_releases):
        """Apply release visibility before limiting the RLS-scoped activity feed."""
        if not visible_releases:
            return []
        rows = self.conn.execute(
            "SELECT payload FROM af_record WHERE kind='run' "
            "AND payload->>'release_id' = ANY(%s::text[]) "
            "ORDER BY (payload->>'at')::timestamptz DESC NULLS LAST, id DESC LIMIT 100",
            (sorted(visible_releases),))
        return [row["payload"] for row in rows]

    def put(self, kind, item, *, replace=False):
        if replace:
            updated = self.conn.execute(
                "UPDATE af_record SET payload=%s,touched=clock_timestamp() WHERE kind=%s AND id=%s",
                (Jsonb(item), kind, item["id"]))
            if updated.rowcount:
                return item
        self.conn.execute("INSERT INTO af_record(kind,id,payload) VALUES(%s,%s,%s)",
                          (kind, item["id"], Jsonb(item)))
        return item

    def event(self, job, role, status, artifact):
        self.conn.execute("INSERT INTO af_event(job_id,role,status,artifact) VALUES(%s,%s,%s,%s)",
                          (job, role, status, artifact))

    def events(self, job="", after=0):
        rows = self.conn.execute(
            "SELECT id,job_id,role,status,artifact,at FROM af_event "
            "WHERE (%s='' OR job_id=%s) AND id>%s ORDER BY id " + ("ASC" if job else "DESC") + " LIMIT 500",
            (job, job, after))
        return [r | {"at": r["at"].isoformat()} for r in rows]
