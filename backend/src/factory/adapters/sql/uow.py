from contextlib import contextmanager
from uuid import uuid4
from sqlalchemy import create_engine, text
from psycopg.types.json import Jsonb
from factory.domain.errors import require
from factory.domain.policy import Policy


class SqlUnitOfWork:
    def __init__(self, url, settings, clock=None):
        self.clock = clock
        self.engine = create_engine(
            url, pool_pre_ping=True, pool_size=5, max_overflow=5, hide_parameters=True
        )
        self.settings = settings

    @contextmanager
    def __call__(self):
        with self.engine.begin() as conn:
            conn.execute(
                text("SELECT set_config('af.tenant',:t,true),set_config('af.team',:g,true)"),
                {"t": self.settings.tenant, "g": self.settings.team},
            )
            yield SqlRepository(conn, self.clock)


class SqlRepository:
    """Table and column identifiers come exclusively from internal callers."""

    def __init__(self, conn, clock=None):
        self.clock = clock
        self.conn = conn

    def query(self, sql, **params):
        return [
            dict(row)
            for row in self.conn.execute(
                text(sql), {k: Jsonb(v) if isinstance(v, (dict, list)) else v for k, v in params.items()}
            ).mappings()
        ]

    def get(self, table, id, lock=False):
        # API cannot update customer records or immutable drafts. Both writer roles
        # take the same transaction lock before loading either resource.
        if lock and table in ("cases", "drafts"):
            self.lock(table + ":" + id)
            lock = False
        result = self.query(f"SELECT * FROM {table} WHERE id=:id" + (" FOR UPDATE" if lock else ""), id=id)
        require(result, "NOT_FOUND", 404)
        return result[0]

    def rows(self, table, **params):
        where = " AND ".join(f"{k}=:{k}" for k in params) or "true"
        return self.query(f"SELECT * FROM {table} WHERE {where} ORDER BY created_at,id", **params)

    def find(self, table, **params):
        return next(iter(self.rows(table, **params)), None)

    def add(self, table, *, ignore=False, **values):
        if table in ("run_events", "effects", "tasks", "case_runs") and self.clock:
            values.setdefault("created_at", self.clock.now())
        cols = ",".join(values)
        args = ",".join(":" + k for k in values)
        clause = " ON CONFLICT DO NOTHING" if ignore else ""
        return next(
            iter(self.query(f"INSERT INTO {table} ({cols}) VALUES ({args}){clause} RETURNING *", **values)),
            None,
        )

    def change(self, table, id, **values):
        cols = ",".join(f"{k}=:{k}" for k in values)
        return self.query(f"UPDATE {table} SET {cols} WHERE id=:_id RETURNING *", _id=id, **values)[0]

    def lock(self, key):
        self.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))", key=key)

    def lock_access(self, actor):
        self.lock("access:" + actor)

    def audit(self, actor, route, reason):
        self.add(
            "audit_log",
            actor=actor,
            action=route,
            reason=reason,
            trace_id=str(uuid4()),
            policy_version=Policy.version,
        )

    def event(self, run, kind, ref, **meta):
        seq = self.query("UPDATE runs SET last_seq=last_seq+1 WHERE id=:r RETURNING last_seq", r=run)[0][
            "last_seq"
        ]
        self.add("run_events", run_id=run, seq=seq, kind=str(kind), data={"case_ref": ref, **meta})

    def events_after(self, run, after):
        return self.query(
            "SELECT seq,kind,data,created_at FROM run_events WHERE run_id=:r AND seq>:s ORDER BY seq LIMIT 500",
            r=run,
            s=after,
        )

    def claim(self):
        return self.query("""WITH due AS (SELECT id FROM jobs WHERE
            (status='READY' AND available_at<=now()) OR (status='LEASED' AND lease_until<now())
            ORDER BY available_at,id LIMIT 2 FOR UPDATE SKIP LOCKED)
            UPDATE jobs SET status='LEASED', lease_until=now()+interval '45 seconds',
            lease_token=gen_random_uuid()::text, attempt=attempt+1 FROM due
            WHERE jobs.id=due.id RETURNING jobs.*""")

    def leased(self, job):
        return bool(
            self.query(
                """SELECT id FROM jobs WHERE id=:id AND lease_token=:token AND status='LEASED'
            AND lease_until>clock_timestamp() FOR UPDATE""",
                id=job["id"],
                token=job["lease_token"],
            )
        )

    def ready(self):
        return self.query("""SELECT version_num='0005_events' AS schema_ok,
            EXISTS(SELECT 1 FROM heartbeat WHERE seen_at>now()-interval '30 seconds') AS worker FROM alembic_version""")[
            0
        ]
