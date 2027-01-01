"""Move a teaching result through the existing Factory without commandeering the open Recorder job."""
from collections import OrderedDict
from dataclasses import dataclass
from datetime import datetime, timezone
from threading import Lock
from time import monotonic
from uuid import uuid4

from factory.application.ports.agents import BatchRunner, Library
from factory.application.services.teaching import Learning
from factory.domain.saved_agents import (
    Approval, Draft, Execution, Recording, Review, TableDemo, Variant,
    checked_table, ledger_program, revised_recipe,
)
from factory.domain.sheets import Program, compile_sheet, ensure
from factory.domain.workflow import digest
from factory.sovereign.knowledge_store import mask
from factory.sovereign.recorder import Conflict


def timestamp():
    return datetime.now(timezone.utc).isoformat()


def owner(session):
    return digest(["recorder-library", str(session)])


class Missing(Exception):
    pass


@dataclass
class Pending:
    owner: str
    expires: float
    revision: str
    request: Review
    recipe: list | None
    job: object


class SavedAgents:
    def __init__(self, learning: Learning, store: Library, runner: BatchRunner):
        self.learning = learning
        self.store = store
        self.runner = runner
        self.pending = OrderedDict()
        self.lock = Lock()

    def index(self, session):
        library = self.store.index(owner(session))
        # The home page needs a title and a revision, not a fresh graph projection.
        with self.learning.lock:
            draft = self.learning.current(session).draft
            if draft:
                library["draft"] = {"id": draft["id"], "version": draft["version"],
                                    "title": draft["suggestion"]["title"], "ready": bool(draft["spec"])}
        return library

    def get(self, session, key, receipt=None):
        item = self.store.get(owner(session), key, receipt)
        if item is None:
            raise Missing
        return item

    def _source(self, session, request, catalog):
        if isinstance(request, Recording):
            with self.learning.lock:
                check = self.learning.current(session).verified.get(request.fingerprint)
            if not check or check.revision != catalog["revision"]:
                raise Conflict
            return ledger_program(check.steps), check.steps, [request.fingerprint]
        if isinstance(request, Draft):
            with self.learning.lock:
                draft = self.learning.current(session).draft
                if (not draft or not draft["spec"] or draft["id"] != request.id
                        or draft["version"] != request.version or draft["revision"] != catalog["revision"]):
                    raise Conflict
                program = Program.model_validate(draft["spec"]["program"])
                return program, None, draft["suggestion"]["evidence"]
        if isinstance(request, TableDemo):
            if request.revision != catalog["revision"]:
                raise Conflict
            checked_table(catalog, request.program)
            return request.program, None, []
        if isinstance(request, Variant):
            original = self.get(session, request.id)
            if request.digest != original["spec"]["digest"]:
                raise Conflict
            ensure(request.program.source == original["spec"]["program"]["source"], "CHANGED_SOURCE")
            return request.program, revised_recipe(original["recipe"], request.program), [request.digest]
        raise ValueError("MISSING_SOURCE")

    def review(self, session, request: Review):
        catalog = self.learning.catalog()
        program, recipe, evidence = self._source(session, request, catalog)
        spec = compile_sheet(catalog, program)
        trace = {"kind": request.kind, "evidence": evidence, "recipe": recipe}
        job = self.learning.workshop.build(trace, spec, catalog)
        # The user asks Factory to build and test. Operations must still wait for explicit approval.
        for action in ("CONFIRM", "PROPOSE", "TEST"):
            job.advance(action)
        tested = job.view()
        if tested["phase"] != "TESTED" or not tested["report"]["passed"]:
            raise Conflict
        with self.lock:
            now = monotonic()
            self.pending[job.id] = Pending(owner(session), now + 1200, catalog["revision"], request, recipe, job)
            while len(self.pending) > 64 or next(iter(self.pending.values())).expires <= now:
                self.pending.popitem(last=False)
        return {"ticket": job.id, "phase": job.phase, "kind": request.kind,
                "spec": spec, "recipe": recipe, "events": tested["events"],
                "report": {key: tested["report"][key] for key in ("passed", "checks", "rows", "changed")}}

    @staticmethod
    def _repeated(saved, approval):
        if saved["spec"]["digest"] != approval.digest or saved["title"] != approval.title:
            raise Conflict
        return saved

    def save(self, session, approval: Approval):
        scope = owner(session)
        ensure(mask(approval.title) == approval.title, "PRIVATE_TITLE")
        saved = self.store.approved(scope, approval.ticket)
        if saved:
            return self._repeated(saved, approval)
        catalog = self.learning.catalog()
        with self.lock:
            # A concurrent retry may have completed while we were loading the graph.
            saved = self.store.approved(scope, approval.ticket)
            if saved:
                return self._repeated(saved, approval)
            item = self.pending.get(approval.ticket)
            if (not item or item.owner != scope or item.expires < monotonic()
                    or item.revision != catalog["revision"] or item.job.spec["digest"] != approval.digest):
                raise Conflict
            job = item.job
            program, recipe, _ = self._source(session, item.request, catalog)
            if recipe != item.recipe or compile_sheet(catalog, program) != job.spec:
                raise Conflict
            job.verify(catalog)
            if job.phase == "TESTED":
                job.advance("APPROVE")
            if job.phase == "APPROVED":
                job.advance("APPLY")
            view = job.view()
            if view["phase"] != "APPLIED" or not view["report"]["passed"]:
                raise Conflict
            record = {
                "id": job.id, "phase": "APPLIED", "title": approval.title,
                "at": timestamp(), "revision": item.revision, "kind": item.request.kind,
                "spec": job.spec, "recipe": recipe, "events": view["events"],
                "tests": view["report"]["checks"], "receipt": str(uuid4()),
            }
            if view.get("factory"):
                record["factory"] = view["factory"]
            if isinstance(item.request, Draft):
                record["fromDraft"] = {"id": item.request.id, "version": item.request.version}
            saved = self.store.save(scope, record)
            del self.pending[approval.ticket]
            return saved

    def run(self, session, key: str, request: Execution, *, receipt=None):
        item = self.get(session, key)
        catalog = self.learning.catalog()
        if item["revision"] != catalog["revision"] or request.digest != item["spec"]["digest"]:
            raise Conflict
        program = Program.model_validate(item["spec"]["program"])
        if compile_sheet(catalog, program) != item["spec"]:
            raise Conflict
        edit, message = request.edit, request.message
        if message:
            ensure(item["recipe"] and program == ledger_program(item["recipe"]), "INVOICE_AGENT_REQUIRED")
            rows = self.runner.invoice(catalog, item["recipe"], message, item.get("factory"))
        else:
            rows = self.runner.execute(catalog, program, request.batch, edit)
        result = {"receipt": receipt or str(uuid4()), "at": timestamp(), "rows": rows,
                  "batch": "invoice" if message else "edit" if edit else request.batch}
        return self.store.record(owner(session), key, request.request, digest(request.model_dump()), result)

    def remove(self, session, key, expected):
        if not self.store.remove(owner(session), key, expected):
            raise Missing
        return {"removed": True}
