"""Generate a missing transformation only in the read-only table runtime."""
from secrets import token_hex

from factory.application.ports.extensions import SkillSandbox, SkillStore, SkillWriter
from factory.domain.generated_skill import RUNTIME, Candidate, SkillContract
from factory.domain.sheets import Operation, ensure, read
from factory.domain.table_partition import split_source
from factory.domain.workflow import digest
from .privacy import private_rows


def owner(session):
    return digest(["table-extensions", str(session)])


def project_rows(rows, inputs):
    return [{k: row[k] for k in inputs} for row in rows]


def extension_key(design):
    steps = [s for s in design.steps if s.skill == "derive"]
    if not steps:
        return None
    ensure(len(steps) == 1 and design.steps[0] == steps[0] and len(steps[0].args) == 2, "INVALID_EXTENSION")
    return steps[0].args[1]


class Extensions:
    def __init__(self, writer: SkillWriter, sandbox: SkillSandbox, store: SkillStore):
        self.writer, self.sandbox, self.store = writer, sandbox, store

    def available(self, session, catalog):
        items = []
        for record in self.store.list_approved(owner(session)):
            candidate = self._checked(record)
            table = catalog["tables"].get(candidate.source)
            if table and candidate.inputs.items() <= table["fields"].items():
                items.append({"id": record["id"], "source": candidate.source, "hash": candidate.fingerprint,
                              **candidate.contract.model_dump(exclude={"examples"})})
        return items

    def approved_match(self, session, design, contract):
        """An approved skill can supersede its own precheck only for the exact tested contract."""
        for record in self.store.list_approved(owner(session)):
            candidate = self._checked(record)
            if candidate.source == design["source"] and candidate.contract.model_dump() == contract:
                return record["id"]
        return None

    def decide(self, session, body):
        self.store.decide(owner(session), body.id, body.digest, body.decision)

    def _checked(self, record):
        candidate = Candidate.model_validate(record["candidate"])
        ensure(candidate.fingerprint == record["hash"], "SKILL_VERSION_CHANGED")
        return candidate

    def _bind(self, catalog, design, record):
        candidate = self._checked(record)
        contract = candidate.contract
        ensure(candidate.source == design.source and record["id"] == extension_key(design)
               and design.steps[0].args[0] == contract.output, "INVALID_SKILL_BINDING")
        table = catalog["tables"].get(design.source)
        ensure(table and candidate.inputs.items() <= table["fields"].items()
               and set(contract.inputs) <= set(design.required), "SKILL_SOURCE_CHANGED")
        # Reuse identical evaluations only inside this single preview, build or run.
        cache = {}

        def apply(sheet):
            rows = private_rows(project_rows(sheet.rows, contract.inputs))
            key = digest(rows)
            if key not in cache:
                cache[key] = self.sandbox.evaluate(candidate.code, rows)
            return candidate.add_column(sheet, cache[key])

        pin = {"id": record["id"], "version": candidate.fingerprint, "tool": RUNTIME, "name": contract.name}
        return catalog | {"skills": catalog["skills"] | {"derive": pin}, "derive": apply}

    def bind_approved(self, session, catalog, design):
        key = extension_key(design)
        if not key:
            return catalog
        return self._bind(catalog, design, self.store.approved(owner(session), key))

    @staticmethod
    def _design(design, contract, key):
        ensure(len(design.steps) < 10 and not extension_key(design), "INVALID_EXTENSION_STEPS")
        required = list(dict.fromkeys([*design.required, *contract.inputs]))
        ensure(len(required) <= 18, "TOO_MANY_REQUIRED_FIELDS")
        step = Operation(skill="derive", args=[contract.output, key])
        return design.model_copy(update={"required": required, "steps": [step, *design.steps]})

    def exercise(self, candidate, catalog, design):
        contract = candidate.contract
        rows, expected = contract.cases(catalog["tables"][design.source]["fields"])
        samples, _ = split_source(catalog, design)
        for batch in ("sample", "changed"):
            rows.extend(project_rows(read(samples, design.source, batch).rows, contract.inputs))
        rows = private_rows(rows)
        values = self.sandbox.evaluate(candidate.code, rows)
        actual = candidate.validate_results(values, len(rows))
        for i, target in enumerate(expected):
            if target != actual[i]:
                raise ValueError(f"Example {i+1}: input {rows[i]!r}, expected {target!r}, got {actual[i]!r}"[:450])
        return actual[:len(expected)]

    def begin(self, catalog, design, contract: SkillContract):
        ensure(design.source in catalog["tables"] and design.business == "table-analysis", "USE_TABLE_ANALYSIS")
        fields = catalog["tables"][design.source]["fields"]
        contract.cases(fields)
        key = token_hex(32)
        design = self._design(design, contract, key)
        split_source(catalog, design)
        return {"id": key, "inputs": {k: fields[k] for k in contract.inputs},
                "design": design.model_dump(), "code": "", "failures": []}

    def bind_existing(self, session, catalog, design, key):
        record = self.store.approved(owner(session), key)
        candidate = self._checked(record)
        design = self._design(design, candidate.contract, key)
        return design, self._bind(catalog, design, record), candidate.contract.name

    def bind_candidate(self, catalog, design, record):
        return self._bind(catalog, design, record)

    def stage(self, session, fingerprint, record):
        self.store.stage(owner(session), record["id"], fingerprint, record)
