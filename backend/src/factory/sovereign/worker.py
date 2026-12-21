"""Separate entry points, database roles and networks. Never log payloads or exception messages."""

import sys
import time

from . import knowledge
from .db import ACTOR, transaction


def tick(task, iteration=1):
    with transaction(ACTOR) as db:
        if task == "seed":
            knowledge.bootstrap(db.conn, db.scope)
            print("Backfill", knowledge.backfill(db.conn, db.scope))
            print("Graph", knowledge.graph(db.conn, db.scope)["source"])
        elif task == "index":
            knowledge.drain(db.conn, db.scope, sweep=iteration % 600 == 0)
        elif task == "scheduler":
            from .runtime import scheduled
            scheduled(db)
        elif task == "delivery":
            from .runtime import dispatch
            dispatch(db)
        elif task == "benchmark":
            print(knowledge.benchmark(db.conn, db.scope))
        else:
            raise ValueError("Unknown worker")


if __name__ == "__main__":
    task = sys.argv[1]
    if task in {"seed", "benchmark"}:
        tick(task)
    else:
        i = 0
        while True:
            i += 1
            try:
                tick(task, i)
            except Exception as exc:
                print(task, type(exc).__name__)
            time.sleep(3 if task != "scheduler" else 15)
