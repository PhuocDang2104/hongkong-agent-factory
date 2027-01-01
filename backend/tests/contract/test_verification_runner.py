"""The same closed, independently generated evidence gates every execution strategy."""
from dataclasses import replace

from factory.application.services.verification_runner import verify_candidate, verify_source
from factory.domain.projects import TableDesign
from factory.domain.verification_contract import build_contract, freeze_suite


def task():
    schema = {"ref": "text", "budget": "number", "spent": "number"}
    rules = [dict(id="gap", left="spent", op="-", right="$budget"),
             dict(id="over", left="gap", op=">", right="0")]
    req = dict(source="totals", key="ref", scope="all", predicate="", missing="separate", duplicates="keep",
               evidence=["goal"], unit="USD", approvals=0, forbidden=["publish"],
               rules=rules, outputs=["ref", "gap", "over"])
    contract = build_contract(req, schema, dict(edition="local"))
    catalog = {"tables": {"totals": {"fields": schema, "rows": []}},
               "skills": {k: {} for k in ["compute", "filter", "select", "unique"]}}
    design = TableDesign.model_validate(dict(source="totals", business="check", title="variance",
        required=["spent", "budget"], steps=[
            dict(skill="compute", args=["spent", "-", "$budget", "difference"]),
            dict(skill="compute", args=["difference", ">", "0", "over"]),
            dict(skill="select", args=["ref", "difference", "over"])]))
    return contract, freeze_suite(contract, 33), design, catalog


def test_native_only_cannot_claim_full_coverage():
    contract, suite, design, catalog = task()
    report = verify_candidate(contract, suite, None, catalog)
    assert not report.passed and report.unverified and report.missing
    assert verify_candidate(contract, suite, design, catalog).passed
    assert not verify_candidate(contract, replace(suite, digest="other"), design, catalog).passed
    wrong = replace(contract, requirements=contract.requirements.model_copy(update={"approvals": 1}))
    assert not verify_candidate(wrong, suite, design, catalog).passed


def test_compare_hidden_batches_instead_of_skill_names_or_output_order():
    contract, suite, design, catalog = task()
    design.steps[-1].args.reverse()
    assert verify_candidate(contract, suite, design, catalog).passed
    design.steps[0].args[0:3] = ["budget", "-", "$spent"]
    assert "gap" in verify_candidate(contract, suite, design, catalog).failed
    design.steps[0].args[0:3] = ["spent", "-", "$budget"]
    design.steps.append(design.steps[-1].model_copy(update={"skill": "filter", "args": ["over", "=", "1"]}))
    assert "scope" in verify_candidate(contract, suite, design, catalog).failed
    design.steps.pop()
    design.steps[-1].args.remove("over")
    assert "over" in verify_candidate(contract, suite, design, catalog).failed


def test_source_omission_cannot_hide_in_final_table():
    fields = [{"name": "Id", "type": "text"}]
    source = [["A"], ["B"]]
    assert verify_source(fields, source, [["A"], ["B"]], 0)
    assert not verify_source(fields, source, [["A"]], 0)
    assert not verify_source(fields, source, [["A"], [""]], 0)
    assert not verify_source(fields, source, [["A"], ["B"]], 1)


def test_lower_logical_flags_to_supported_arithmetic_without_overwriting_an_alias():
    from factory.application.services.verification_runner import normalize_flags
    from factory.domain.sheets import execute
    _, _, design, catalog = task()
    catalog["tables"]["totals"]["rows"] = [
        {"ref": "x", "spent": a, "budget": b} for a, b in [(1, 1), (0, 1), (1, 0), (0, 0)]]
    def operation(args):
        return {"skill": "compute", "args": args}
    steps = [operation(["spent", ">", "0", "paid"]), operation(["budget", ">", "0", "budgeted"]),
             operation(["paid", "or", "$budgeted", "either"]), operation(["paid", "and", "$budgeted", "both"])]
    data = design.model_dump() | {"steps": steps}
    plan = normalize_flags(data, catalog["tables"]["totals"]["fields"])
    assert data["steps"] == steps and plan is not data
    result = execute(catalog, TableDesign.model_validate(plan))
    assert [(r["either"], r["both"]) for r in result.rows] == [(1, 1), (1, 0), (1, 0), (0, 0)]
    # An unproven number must never be treated as a flag.
    unknown = data | {"steps": [operation(["spent", "or", "$budget", "either"])]}
    assert normalize_flags(unknown, catalog["tables"]["totals"]["fields"]) == unknown


def test_joined_predicates_do_not_consume_the_output_threshold_or_break_foreign_keys():
    main = {"ref": "text", "tenant": "text", "load": "number", "state": "text"}
    related = {"code": "text", "level": "number", "owner": "text"}
    schema = main | {"clients." + k: v for k, v in related.items()}
    rules = [dict(id="active", left="state", op="=", right="valid"),
             dict(id="selected", left="clients.level", op="=", right="4"),
             dict(id="both", left="active", op="and", right="$selected"),
             dict(id="hot", left="load", op=">", right="23")]
    req = dict(source="samples", key="ref", scope="where", predicate="both", missing="separate",
               duplicates="keep", evidence=["goal"], unit="kW", approvals=0, forbidden=["publish"],
               rules=rules, outputs=["ref", "clients.owner", "hot"])
    paths = [{"from": "samples", "key": "tenant", "to": "clients"}]
    contract = build_contract(req, schema, dict(edition="local", joins=paths))
    catalog = {"tables": {"samples": {"fields": main}, "clients": {"fields": related}},
               "paths": paths,
               "skills": {k: {} for k in ["join", "compute", "filter", "select"]}}
    design = TableDesign.model_validate(dict(source="samples", business="check", title="hot",
        required=["load"], steps=[
            dict(skill="join", args=["tenant", "clients"]),
            dict(skill="filter", args=["state", "=", "valid"]),
            dict(skill="filter", args=["clients.level", "=", "4"]),
            dict(skill="compute", args=["load", ">", "23", "hot"]),
            dict(skill="select", args=req["outputs"])]))
    for seed in range(4):
        suite = freeze_suite(contract, seed)
        assert verify_candidate(contract, suite, design, catalog).passed
        design.steps[3].args[1] = ">="
        assert "hot" in verify_candidate(contract, suite, design, catalog).failed
        design.steps[3].args[1] = ">"
