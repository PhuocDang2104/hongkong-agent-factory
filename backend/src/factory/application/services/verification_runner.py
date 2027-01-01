"""Read-only evidence adapters for the requirements pinned before planning."""
import csv
from dataclasses import dataclass
from io import StringIO
from math import isclose

from factory.domain.sheets import COMPARISONS, execute
from factory.domain.table_partition import split_source
from factory.domain.verification_contract import VerificationContract, Expectations, freeze_suite
from factory.domain.workflow import digest
from . import source_proof


@dataclass(frozen=True)
class VerificationReport:
    checks: tuple
    failed: tuple = ()
    missing: tuple = ()
    evidence: str = ""
    diagnostic: str = ""
    cached: bool = False

    @property
    def passed(self):
        return bool(self.checks and self.evidence) and not (self.failed or self.missing)

    @property
    def unverified(self):
        return bool(self.missing)

    def summary(self):
        return {"checks": [{"checkId": k, "status": "missing" if k in self.missing
                            else "failed" if k in self.failed else "passed", "evidenceRef": self.evidence}
                           for k in self.checks], "passed": self.passed}


def normalize_flags(design, source_fields, complete_fields=None):
    """Lower a logical expression on two proven binary flags to the sheet's existing operators."""
    steps = design.get("steps", [])
    if not isinstance(steps, list) or not all(isinstance(s, dict) and isinstance(s.get("args"), list)
                                               for s in steps):
        return design
    taken = set(source_fields)
    flags = set()
    rewritten = []
    for s in steps:
        args = s.get("args")
        if (s.get("skill") != "compute" or not isinstance(args, list) or len(args) != 4
                or not all(isinstance(a, str) for a in args)):
            rewritten.append(s)
            continue
        left, op, right, alias = args
        if op in ("or", "and") and left in flags and right.startswith("$") and right[1:] in flags:
            if op == "and":
                rewritten.append({"skill": "compute", "args": [left, "*", right, alias]})
            else:
                temp = "flagSum"
                while temp in taken or any(temp in step.get("args", []) for step in steps):
                    temp += "X"
                rewritten.append({"skill": "compute", "args": [left, "+", right, temp]})
                rewritten.append({"skill": "compute", "args": [temp, ">", "0", alias]})
                taken.add(temp)
            flags.add(alias)
        else:
            if op in COMPARISONS:
                flags.add(alias)
            rewritten.append(s)
        taken.add(alias)
    result = design | {"steps": rewritten}
    # Partition runs before joins. A complete related input is guarded by lookup instead.
    # Never discard an unknown or incomplete requirement.
    if complete_fields and isinstance(design.get("required"), list):
        targets = {s["args"][1] for s in steps if s.get("skill") == "join" and len(s["args"]) == 2
                   and isinstance(s["args"][1], str)}
        bound = {f"{t}.{k}" for t in targets for k in complete_fields.get(t, ())}
        result["required"] = [k for k in design["required"] if k not in bound]
    return result


def pinned_suite(pin):
    req = Expectations.model_validate(pin["requirements"])
    summary = pin["summary"]
    contract = VerificationContract(req, pin["schema"], tuple(summary["required"]), summary["digest"],
                                    tuple(tuple(link) for link in summary["links"]))
    suite = freeze_suite(contract, pin["seed"])
    if suite.digest != pin["suite_digest"] or contract.summary() != summary:
        raise ValueError("stale_suite")
    return contract, suite


def _run(catalog, design, case):
    # No row from the caller's catalog may be used as an example. Build related registers from
    # the same synthetic records. An unresolved foreign key or an ambiguous lookup fails closed.
    source = catalog["tables"][design.source]
    rows = [{k: row[k] for k in source["fields"]} for row in case.inputs]
    tables = {design.source: source | {"rows": rows}}
    for step in design.steps:
        if step.skill != "join":
            continue
        key, target = step.args
        other = catalog["tables"][target]
        related = {}
        for row, probe in zip(rows, case.inputs, strict=True):
            if not row.get(key):
                continue
            cells = {field: probe[target + "." + field] for field in other["fields"] if field != "code"}
            item = cells | {"code": row[key]}
            if related.setdefault(row[key], item) != item:
                raise ValueError("ambiguous_reference")
        tables[target] = other | {"rows": list(related.values())}
    isolated, errors = split_source(catalog | {"tables": tables}, design)
    skipped = {id(error["row"]) for error in errors}
    return execute(isolated, design), [i for i, row in enumerate(rows) if id(row) in skipped]


def _aliases(contract, design):
    # Rebind only aliases with proven operand lineage. Never pick a column by looking at
    # the expected answer, which could conceal an implementation that swapped two labels.
    aliases = {k: k for k in contract.schema}
    for rule in contract.requirements.rules:
        right = rule.right
        if right.startswith("$"):
            right = "$" + aliases.get(right[1:], right[1:])
        args = [aliases.get(rule.left, rule.left), rule.op, right]
        matches = [s.args[3] for s in design.steps if s.skill == "compute" and len(s.args) == 4
                   and s.args[:3] == args]
        aliases[rule.id] = matches[0] if len(matches) == 1 else rule.id
    return aliases


def _equal(a, b):
    if type(a) in (float, int) and type(b) in (float, int):
        return isclose(a, b, rel_tol=0, abs_tol=0.0000005)
    return type(a) is type(b) and a == b


def verify_candidate(contract, suite, compiled, runtime):
    """Real sheet execution (including an already bound sandbox worker) against held-out probes."""
    req = contract.requirements
    checks = ("scope", "exceptions", "approval", *req.outputs)
    if (compiled is None or compiled.source != req.source or
            digest([contract.digest, suite.seed, [vars(c) for c in suite.cases]]) != suite.digest):
        return VerificationReport(checks, missing=checks)
    if req.approvals:
        return VerificationReport(checks, missing=checks)
    failures = set()
    evidence = []
    aliases = _aliases(contract, compiled)
    try:
        for case in suite.cases:
            sheet, exceptions = _run(runtime, compiled, case)
            evidence.append([sheet.rows, exceptions])
            if exceptions != case.exceptions:
                failures.add("exceptions")
            if len(sheet.rows) != len(case.expected):
                failures.add("scope")
                continue
            for field in req.outputs:
                key = field if field in sheet.fields else aliases[field]
                if key not in sheet.fields or any(not _equal(row[key], wanted[field])
                        for row, wanted in zip(sheet.rows, case.expected, strict=True)):
                    failures.add(field)
    except (ValueError, TypeError, KeyError, ArithmeticError, IndexError):
        return VerificationReport(checks, missing=checks)
    return VerificationReport(checks, tuple(sorted(failures)), evidence=digest([suite.digest, evidence]))


def verify_source(fields, expected, actual, uncertain):
    return bool(fields and expected and not uncertain and actual == expected
                and all(len(row) == len(fields) for row in actual))


def report_probe(fields):
    """Two synthetic rows, including a repeated source cell. Only local, fictitious data."""
    values = {"number": ("14", "29"), "date": ("2026-04-11", "2026-05-16"),
              "email": ("alpha@example.test", "beta@example.test"),
              "status": ("Stage A", "Stage A"), "priority": ("High", "Normal")}
    rows = [[values.get(f["type"], (f"Blue{j}", f"Gold{j}"))[i] for j, f in enumerate(fields)]
            for i in range(2)]
    buf = StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerows([[f["name"] for f in fields], *rows])
    return buf.getvalue().strip(), rows


@dataclass(frozen=True)
class OCRProbe:
    text: str
    rows: tuple[tuple[str, str], ...]
    evidence: str


def _format_rows(fields, rows):
    return [" · ".join(f"{f['name']}: {value}" for f, value in zip(fields, row, strict=True)) for row in rows]


def _delivery_issue(batches, observed, approvals):
    if not isinstance(observed, list) or len(observed) != len(batches):
        return "The report graph did not return exactly one result per input batch."
    for rows, result in zip(batches, observed, strict=True):
        if not isinstance(result, dict) or not isinstance(result.get("reviews"), list):
            return "The report graph did not return verifiable review checkpoints."
        actual = result["reviews"]
        if len(actual) != approvals:
            return (f"The report graph requires {approvals} human approval checkpoints but executed {len(actual)}. "
                    "Respect the confirmed review policy. If it conflicts with the brief, ask for clarification.")
        if any(review != rows for review in actual):
            return "A review checkpoint did not receive the full extracted rows in the expected order."
        if result != {"rows": rows, "reviews": actual}:
            return "The final report changed or omitted extracted rows. Check the path from extraction to output."
    return ""


def _report_lines(report, fields, source, expected, language):
    from .field_coverage import assess_source

    columns = [f["name"] for f in fields]
    table = report(dict(columns=columns, field_specs=fields, purpose="Copy the synthetic records without alteration.",
                        language=language, source=source))
    if table is None or table.columns != columns:
        return None
    findings = assess_source(source, table, fields)
    actual = [r.cells for r in table.rows]
    if not verify_source(fields, expected, actual, sum(f.status != "observed" for f in findings)):
        return None
    return _format_rows(fields, actual)


def verify_report(report, evaluate, plan, graph, language, requirements, remaining, ocr_probe=None,
                  *, scope="", extraction_proof=None):
    """Check typed extraction independently of a clean, release-scoped PNG and its OCR rows."""
    kinds = {n["data"]["skill"] for n in graph["nodes"]}
    image = "imageInput" in kinds
    checks = (("browser_png_ocr", "ocr_source_cells") if image else ()) + ("typed_source_cells", "report_graph")
    evidence = []
    try:
        fields = plan["spec"]["fields"]
        if (not report or not (image or "textInput" in kinds or "documentInput" in kinds) or "tableReport" not in kinds or
                not set(requirements["outputs"]) <= {f["name"] for f in fields}):
            return VerificationReport(checks, missing=checks)
        probes = []
        if image:
            proof = ocr_probe() if ocr_probe else None
            if not isinstance(proof, OCRProbe) or not proof.evidence:
                return VerificationReport(checks, missing=checks)
            evidence.append(proof.evidence)
            probes.append(([dict(name="Color", type="text"), dict(name="Count", type="number")],
                           proof.text, [list(row) for row in proof.rows]))
        probes.append((fields, *report_probe(fields)))
        # The Studio evaluator is pure. Prove delivery first, before spending
        # tokens extracting rows for a graph that cannot meet its review policy.
        batches = [_format_rows(spec, rows) for spec, _, rows in probes]
        if remaining() <= 0:
            return VerificationReport(checks, missing=checks[len(evidence):])
        observed = evaluate(graph, batches, remaining())
        issue = _delivery_issue(batches, observed, requirements["approvals"])
        if issue:
            return VerificationReport(checks, failed=("report_graph",), missing=checks[len(evidence):-1],
                                      diagnostic=issue)
        # A successful extraction must have reproduced every synthetic line exactly.
        # Rebuild its evidence from today's verified OCR, probes and actual graph run.
        # Only the paid calls are reusable. Never cache inputs, rows or human approvals.
        delivery = digest([graph, observed])
        if scope and extraction_proof and remaining() > 0:
            extracted = [digest([source, batch]) for (_, source, _), batch in zip(probes, batches, strict=True)]
            expected_evidence = digest([*evidence, *extracted, delivery])
            if source_proof.matches(extraction_proof, scope, expected_evidence):
                return VerificationReport(checks, evidence=expected_evidence, cached=True)
        for (spec, source, expected), batch in zip(probes, batches, strict=True):
            if remaining() <= 0 or not (lines := _report_lines(report, spec, source, expected, language)):
                break
            if lines != batch:
                break
            evidence.append(digest([source, lines]))
        else:
            if remaining() > 0:
                evidence.append(delivery)
    except (ValueError, KeyError, TypeError):
        pass
    return VerificationReport(checks, missing=checks[len(evidence):], evidence=digest(evidence) if evidence else "")
