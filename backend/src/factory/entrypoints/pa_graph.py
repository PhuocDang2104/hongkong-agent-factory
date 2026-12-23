"""Internal, keyless training projection. Not a proxy. No user-controlled inputs."""
import json
import os
from pathlib import Path
from threading import Lock
from typing import Literal

from fastapi import FastAPI, HTTPException

from factory.adapters.training_graph import query_graph

app = FastAPI(openapi_url=None)
reader = Lock()
# Public runtime receives an allowlisted snapshot and has no Enterprise socket.
snapshot = json.loads(Path("/run/training/catalog.json").read_bytes()) if os.getenv("PA_PUBLIC") == "1" else None


@app.get("/healthy")
def health():
    return {"ok": True}


@app.get("/samples/{kind}")
def sample(kind: Literal["rest", "sheets", "excel"]):
    # Serve the provider's response shape from the reviewed synthetic edition only.
    source, fields = {
        "rest": ("incidents", ["code", "service", "acknowledged", "impact"]),
        "sheets": ("orders", ["code", "invoice", "vendor", "amount", "billed"]),
        "excel": ("batches", ["code", "rows", "expectedRows", "amount", "declared"]),
    }[kind]
    rows = catalog()["tables"][source]["rows"]
    if kind == "rest":
        return {"items": [{k: r[k] for k in fields} for r in rows]}
    # Express sample currency in thousands. Long digit strings stay blocked as potential identifiers.
    money = {"amount", "billed", "declared"}
    header = [f"{k}_kVND" if k in money else k for k in fields]

    def thousands(value):
        return value / 1000 if value % 1000 else value // 1000

    matrix = [[thousands(r[k]) if k in money else r[k] for k in fields] for r in rows]
    return {"values": [header, *matrix]}


@app.get("/catalog")
def catalog():
    if snapshot is not None:
        return snapshot
    if not reader.acquire(timeout=8):
        raise HTTPException(503, "GRAPH_BUSY")
    try:
        return query_graph()
    except Exception as exc:
        print("Training projection unavailable", type(exc).__name__)
        raise HTTPException(503, "GRAPH_UNAVAILABLE") from None
    finally:
        reader.release()
