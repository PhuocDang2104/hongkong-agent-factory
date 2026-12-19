import csv
import io
import asyncio
import time
from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response, StreamingResponse
from starlette.concurrency import run_in_threadpool
from factory.application.queries.get_run import snapshot, approval
from factory.domain.errors import Rejected
from ..dependencies import Context
from ..schemas import Start, Decision, Edit, RunEvent

router = APIRouter()


@router.get("/runs")
def runs(ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.rows("runs")[::-1])


@router.post("/runs", status_code=202)
def start(data: Start, ctx: Context = Depends()):
    return ctx.write(
        "build", data.model_dump(), lambda db, a: ctx.f.start.execute(db, a, **data.model_dump()), 202
    )


@router.get("/runs/{id}")
def run(id: str, ctx: Context = Depends()):
    return ctx.read(lambda db, p: snapshot(db, id))


@router.get("/runs/{id}/report")
def report(id: str, ctx: Context = Depends()):
    rows = run(id, ctx)["cases"]
    stream = io.StringIO()
    writer = csv.writer(stream)
    cols = ["case_ref", "alias", "version", "state", "reason", "receipt_id"]
    writer.writerow(cols)
    for r in rows:
        values = [str(r[k] or "") for k in cols]
        writer.writerow(
            [
                ("'" + v)
                if v.lstrip().startswith(("=", "-", "+", "@")) or v.startswith(("\t", "\r"))
                else v
                for v in values
            ]
        )
    return Response(
        stream.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=shift.csv"},
    )


@router.get("/runs/{id}/events", responses={200: {"content": {"text/event-stream": {}}}})
async def events(id: str, request: Request, after: int = 0, ctx: Context = Depends()):
    cursor = request.headers.get("last-event-id", "")
    start = int(cursor) if cursor.isdecimal() and len(cursor) < 12 else after

    def poll(pos):
        def query(db, p):
            latest = db.get("runs", id)["last_seq"]
            if pos < 0 or pos > latest or latest - pos > 500:
                return None
            return db.events_after(id, pos)

        return ctx.read(query)

    first = await run_in_threadpool(poll, start)

    async def stream():
        pos = start
        rows = first
        heartbeat = time.monotonic()
        yield ": connected\n\n"
        while not await request.is_disconnected():
            if rows is None:
                yield "event: snapshot.required\ndata: {}\n\n"
                break
            for item in rows:
                pos = item["seq"]
                msg = RunEvent(run_id=id, seq=pos, kind=item["kind"], **item["data"])
                yield f"id: {pos}\nevent: {msg.kind.value}\ndata: {msg.model_dump_json(exclude_none=True)}\n\n"
            if time.monotonic() - heartbeat >= 15:
                heartbeat = time.monotonic()
                yield ": heartbeat\n\n"
            await asyncio.sleep(0.55)
            try:
                rows = await run_in_threadpool(poll, pos)
            except Rejected:
                yield "event: access.revoked\ndata: {}\n\n"
                break

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-store"},
    )


@router.get("/approvals/{id}")
def detail(id: str, ctx: Context = Depends()):
    return ctx.read(lambda db, p: approval(db, id, p.actor, p.role, ctx.f.clock.now()))


@router.post("/approvals/{id}/decisions")
def decide(id: str, data: Decision, ctx: Context = Depends()):
    return ctx.write(
        "decide", data.model_dump(), lambda db, a: ctx.f.decide.execute(db, a, id, data.model_dump())
    )


@router.post("/approvals/{id}/edits")
def edit(id: str, data: Edit, ctx: Context = Depends()):
    return ctx.write(
        "build", data.model_dump(), lambda db, a: ctx.f.decide.execute(db, a, id, data.model_dump())
    )


@router.get("/artifacts/{id}")
def artifact(id: str, ctx: Context = Depends()):
    return Response(ctx.read(lambda db, p: ctx.f.store.get(db, id)), media_type="text/plain")


@router.get("/documents/{id}")
def document(id: str, ctx: Context = Depends()):
    return Response(ctx.read(lambda db, p: ctx.f.store.get(db, id, True)), media_type="application/pdf")


@router.get("/receipts/{id}")
def receipt(id: str, ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.get("effects", id))
