"""Cloud acceptance against the local staging socket. Only synthetic test fixtures are used."""

import http.client
import json
import os
import socket
import sys
import time
from pathlib import Path


def request(path, body=None, *, status=200):
    conn = http.client.HTTPConnection("localhost", timeout=20)
    with socket.socket(socket.AF_UNIX) as client:
        client.settimeout(20)
        client.connect(os.environ["STAGE"] + "/run/web.sock")
        conn.sock = client
        conn.request("GET" if body is None else "POST", "/api/v1/" + path,
                     json.dumps(body) if body is not None else None, {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != status:
            raise RuntimeError((path.split("/")[0], response.status))
        return json.loads(response.read())


def wait_for(collection, predicate):
    for _ in range(45):
        for row in request("workspace")[collection]:
            if predicate(row):
                return row
        time.sleep(1)
    raise RuntimeError("Timed out waiting for " + collection)


def seed():
    job = request("proposals", {"query": "Document checklist without an LLM", "kind": "documents"})
    key = job["id"]
    path = "jobs/" + key + "/decisions"
    for decision in ("CONFIRM", "PROPOSE"):
        job = request(path, {"decision": decision, "version": job["version"]})
    tested = request(f"workflows/{key}/tests", {"version": job["version"]})
    approved = request(path, {"decision": "APPROVE", "version": tested["version"]})
    released = request(f"workflows/{key}/deploy", {"version": approved["version"]})
    desk = released["desk_id"]
    request("desks/" + desk, {"action": "SCHEDULE", "timezone": "UTC", "schedule": "00:00"})
    try:
        record = wait_for("runs", lambda r: r["desk_id"] == desk and r["trigger"] == "schedule")
    finally:
        request("desks/" + desk, {"action": "SCHEDULE", "schedule": None})
    ticket = wait_for("approvals", lambda t: t["run_id"] == record["id"])
    assert record["model_calls"] == 0 and ticket["status"] == "PENDING"
    print("Scheduled", record["id"], "runtime_ms", record["latency_ms"], "ticket", ticket["id"])
    return ticket["id"]


def resume(ticket):
    path = "approvals/" + ticket + "/decisions"
    queued = request(path, {"decision": "APPROVE"})
    assert queued["status"] == "QUEUED"
    duplicate = request(path, {"decision": "APPROVE"}, status=409)
    assert duplicate["detail"] == "CONSUMED"
    receipt = wait_for("receipts", lambda r: r["id"] == ticket)
    assert receipt["mode"] == "FIXTURE"
    print("Resumed one scheduled ticket, duplicate blocked, receipt", ticket, receipt["mode"])


if __name__ == "__main__":
    output = Path(sys.argv[2]) / "pending-ticket"
    if sys.argv[1] == "seed":
        output.write_text(seed())
    elif sys.argv[1] == "resume":
        resume(output.read_text())
