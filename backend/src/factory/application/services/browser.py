"""Preview and prepare against the same revision. A browser still needs a local toolbar approval."""
import math
import re
from uuid import UUID

from factory.application.ports.browser import ApprovedResults, BrowserCompiler, Sources
from factory.application.services.teaching import Unavailable
from factory.domain.browser import Feed, Prepare
from factory.domain.sheets import ensure
from factory.domain.workflow import digest
from factory.sovereign.knowledge_store import mask
from factory.sovereign.recorder import Conflict


def checked_rows(rows: list[dict], *, sample_currency: bool = False):
    ensure(0 < len(rows) <= 50 and isinstance(rows[0], dict) and 0 < len(rows[0]) <= 40, "BAD_TABLE")
    keys = list(rows[0])
    for key in keys:
        ensure(isinstance(key, str) and 0 < len(key) <= 64 and key.isprintable()
               and key not in {"__proto__", "prototype", "constructor"}
               and not re.search(r"password|passwd|token|secret|auth|cookie|api.?key|otp|cvv|cvc", key, re.I),
               "INVALID_FIELD")
    for row in rows:
        ensure(isinstance(row, dict) and row.keys() == rows[0].keys(), "COLUMNS_CHANGED")
        for key, v in row.items():
            # A one-dong difference can produce six digits, a point and three more digits.
            # Only the internal projection emits trusted numeric kVND columns. Keep strings,
            # provider data and account-like identifiers subject to the normal privacy check.
            amount = (sample_currency and key in {"amount_kVND", "declared_kVND", "billed_kVND"}
                      and type(v) is float and 0 <= v < 1_000_000 and v == round(v, 3))
            ensure(isinstance(v, (str, float, int)) and len(str(v)) <= 160
                   and (not isinstance(v, float) or math.isfinite(v))
                   and str(v).isprintable() and (amount or mask(str(v)) == str(v)), "UNEXPECTED_CELL")
    return keys


class BrowserAgents:
    def __init__(self, feeds: Sources, compiler: BrowserCompiler, learning: ApprovedResults):
        self.feeds, self.compiler, self.learning = feeds, compiler, learning

    def source(self, session: UUID, source: Feed, *, sample_only=False):
        if source == "fixed":
            rows, identity, sample = [{}], "fixed", False
        elif source == "factory":
            job = self.learning.context(session)["job"]
            result = (job or {}).get("result")
            if not result or job["phase"] != "APPLIED" or not result.get("receipt"):
                raise Conflict
            rows, identity, sample = result["rows"], job["spec"]["digest"], True
        else:
            try:
                rows, identity, sample = (self.feeds.read(source, sample_only=True) if sample_only
                                          else self.feeds.read(source))
                ensure(not sample_only or sample, "PRIVATE_CONNECTOR")
            except Exception as error:
                print("Browser connector unavailable", source, type(error).__name__, flush=True)
                raise Unavailable("CONNECTOR_UNAVAILABLE") from None
        keys = [] if source == "fixed" else checked_rows(
            rows, sample_currency=sample and source in {"sheets", "excel"})
        schema = digest([source, identity, keys])
        return {"schema_id": schema, "sample": sample, "columns": keys, "rows": rows,
                "snapshot": digest([schema, rows])}

    def prepare(self, session: UUID, request: Prepare):
        recipe = request.recipe
        current = self.source(session, recipe.source)
        if (current["snapshot"] != request.snapshot or recipe.schema_id != current["schema_id"]
                or request.row >= len(current["rows"])):
            raise Conflict
        row = current["rows"][request.row]
        ensure(all(not s.column or s.column in row for s in recipe.steps), "INVALID_COLUMN")
        values = self.compiler.resolve(recipe, row)
        return {"recipe": recipe.model_dump(), "values": values, "row": request.row}
