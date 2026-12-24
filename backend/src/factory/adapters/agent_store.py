"""Single-process Recorder storage. This file belongs only to the SSH test instance."""
import json
import sqlite3
from threading import RLock

from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict

_SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS agents (
    owner TEXT NOT NULL, id TEXT NOT NULL, signature TEXT NOT NULL, item TEXT NOT NULL,
    PRIMARY KEY(owner,id), UNIQUE(owner,signature)
);
CREATE TABLE IF NOT EXISTS approvals (
    owner TEXT NOT NULL, ticket TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(owner,ticket),
    FOREIGN KEY(owner,id) REFERENCES agents(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS runs (
    owner TEXT NOT NULL, id TEXT NOT NULL, request TEXT NOT NULL, signature TEXT NOT NULL, result TEXT NOT NULL,
    PRIMARY KEY(owner,id,request),
    FOREIGN KEY(owner,id) REFERENCES agents(owner,id) ON DELETE CASCADE
);
"""


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


class AgentStore:
    def __init__(self, path: str):
        self.db = sqlite3.connect(path, timeout=5, check_same_thread=False)
        self.lock = RLock()
        self.db.executescript(_SCHEMA)

    def index(self, owner):
        with self.lock, self.db as db:
            db.execute("BEGIN")
            items = [json.loads(row[0]) for row in db.execute(
                "SELECT item FROM agents WHERE owner=? ORDER BY rowid DESC", (owner,))]
            recent = db.execute(
                """SELECT id,result FROM runs WHERE owner=? AND rowid IN (
                    SELECT max(rowid) FROM runs WHERE owner=? GROUP BY id
                    UNION SELECT rowid FROM (SELECT rowid FROM runs WHERE owner=? ORDER BY rowid DESC LIMIT 100)
                ) ORDER BY rowid DESC""", (owner, owner, owner))
            agents, activity = {}, []
            for item in items:
                key = item["id"]
                agents[key] = {k: item[k] for k in ("id", "title", "kind", "at", "phase", "receipt")}
                if "fromDraft" in item:
                    agents[key]["fromDraft"] = item["fromDraft"]
                agents[key].update(source=item["spec"]["program"]["source"], digest=item["spec"]["digest"],
                                   steps=len(item["spec"]["program"]["steps"]), lastRun=None)
                activity.append({"id": key, "kind": "saved", "at": item["at"], "receipt": item["receipt"]})
            for key, data in recent:
                result = json.loads(data)
                entry = {"id": key, "kind": "run", "count": len(result["rows"]),
                         "receipt": result["receipt"], "at": result["at"], "batch": result["batch"]}
                if result["batch"] == "invoice":
                    entry["invoice"] = {k: result["rows"][0][k] for k in ("invoice", "code", "delta")}
                if not agents[key]["lastRun"]:
                    agents[key]["lastRun"] = entry
                activity.append(entry)
        ordered = sorted(agents.values(), key=lambda a: (a["lastRun"] or a)["at"], reverse=True)
        return {"agents": ordered, "activity": sorted(activity, key=lambda x: x["at"], reverse=True)[:100]}

    def get(self, owner, key, receipt=None):
        with self.lock:
            row = self.db.execute(
                """SELECT item, (SELECT result FROM runs WHERE owner=a.owner AND id=a.id
                                AND (? IS NULL OR json_extract(result,'$.receipt')=?)
                                ORDER BY rowid DESC LIMIT 1)
                   FROM agents a WHERE owner=? AND id=?""", (receipt, receipt, owner, key)).fetchone()
        if not row or (receipt and not row[1]):
            return None
        return json.loads(row[0]) | {"latest": json.loads(row[1]) if row[1] else None}

    def approved(self, owner, ticket):
        with self.lock:
            row = self.db.execute(
                """SELECT a.item FROM approvals t JOIN agents a ON t.owner=a.owner AND t.id=a.id
                   WHERE t.owner=? AND t.ticket=?""", (owner, ticket)).fetchone()
        return json.loads(row[0]) if row else None

    def save(self, owner, item):
        signature = digest([item["title"], item["spec"]["digest"], item["recipe"], item["revision"]])
        with self.lock, self.db as db:
            db.execute("BEGIN IMMEDIATE")
            previous = self.approved(owner, item["id"])
            if previous:
                if previous["title"] != item["title"] or previous["spec"] != item["spec"]:
                    raise Conflict
                return previous
            existing = db.execute("SELECT item FROM agents WHERE owner=? AND signature=?",
                                  (owner, signature)).fetchone()
            saved = json.loads(existing[0]) if existing else item
            if not existing:
                db.execute("INSERT INTO agents VALUES(?,?,?,?)", (owner, item["id"], signature, encode(item)))
            db.execute("INSERT INTO approvals VALUES(?,?,?)", (owner, item["id"], saved["id"]))
            return saved

    def record(self, owner, key, request, signature, result):
        with self.lock, self.db as db:
            db.execute("BEGIN IMMEDIATE")
            previous = db.execute("SELECT signature,result FROM runs WHERE owner=? AND id=? AND request=?",
                                  (owner, key, request)).fetchone()
            if previous:
                if previous[0] != signature:
                    raise Conflict
                return json.loads(previous[1])
            if not db.execute("SELECT 1 FROM agents WHERE owner=? AND id=?", (owner, key)).fetchone():
                raise Conflict
            db.execute("INSERT INTO runs VALUES(?,?,?,?,?)", (owner, key, request, signature, encode(result)))
            return result

    def remove(self, owner, key, digest):
        with self.lock, self.db as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT item FROM agents WHERE owner=? AND id=?", (owner, key)).fetchone()
            if not row:
                return False
            if json.loads(row[0])["spec"]["digest"] != digest:
                raise Conflict
            db.execute("DELETE FROM agents WHERE owner=? AND id=?", (owner, key))
            return True
