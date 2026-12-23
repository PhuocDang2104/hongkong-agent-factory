"""Internal, keyless training projection. Not a proxy. No user-controlled inputs."""
from threading import Lock

from fastapi import FastAPI, HTTPException

from factory.adapters.training_graph import query_graph

app = FastAPI(openapi_url=None)
reader = Lock()


@app.get("/healthy")
def health():
    return {"ok": True}


@app.get("/catalog")
def catalog():
    if not reader.acquire(timeout=8):
        raise HTTPException(503, "GRAPH_BUSY")
    try:
        return query_graph()
    except Exception as exc:
        print("Training projection unavailable", type(exc).__name__)
        raise HTTPException(503, "GRAPH_UNAVAILABLE") from None
    finally:
        reader.release()
