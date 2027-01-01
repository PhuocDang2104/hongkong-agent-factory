"""A field marked required in a confirmed creation must reach the report guard."""
import json

import pytest

from factory.adapters.models.discovery import DRAFT, build_tool, intake, project_result
from factory.adapters.models.output_schema import InvalidModelOutput, validate_json
from factory.application.ports.studio import ReportTable, Session
from factory.application.services.discovery import discovery_context
from factory.application.services.input_report import prepare_report
from factory.application.services.report_execution import ReportRun
from factory.application.services.report_review import stage_report
from factory.application.services.workflow_assistant import Question

SKILLS = ["textInput", "tableReport"]
FIELDS = [dict(name="Route", type="text"), dict(name="Units", type="number", required=True),
          dict(name="Dispatcher", type="text", required=False)]


def plan(fields):
    return dict(title="Route log", layout="Table", reply="Ready to confirm", lang="en",
                goal="Read routes from input. Units are mandatory.", fields=fields)


def steps():
    return [dict(id=skill, skill=skill, parameter="", rules=[], label="", parents=parents)
            for skill, parents in [("textInput", []), ("tableReport", ["textInput"]), ("output", ["tableReport"])]]


@pytest.mark.parametrize("builder", ["propose_draft", "build_project"])
def test_required_declaration_survives_creation_and_checks_actual_missing_cells(builder):
    if builder == "propose_draft":
        tool, options = DRAFT, {"skills": SKILLS}
    else:
        tool, options = build_tool(SKILLS + ["output"]), {"steps": steps()}
    args = validate_json(json.dumps(plan(FIELDS) | options), tool, tool=True)
    if builder == "propose_draft":
        spec = intake(builder, args, {"selected_skills": []}).spec.model_dump()
    else:
        spec = project_result(builder, args, [], False)["spec"]
    assert spec["fields"] == [FIELDS[0], FIELDS[1], {"name": "Dispatcher", "type": "text"}]
    session = Session(id="fleet", skills=SKILLS, messages=[], versions=[
        dict(spec=spec, started=1., request=args["goal"], checkpoints=[1.]*10)])
    state = {"session:fleet": session.model_dump(exclude_none=True)}
    body = ReportRun(desk="fleet", version=1, lang="en", reviewed=True, text="Route,Units,Dispatcher\nS-9,,")
    view = prepare_report(state, body)
    table = ReportTable(columns=view["columns"], model="test", summary="Observation",
                        rows=[dict(cells=["S-9", "", ""], evidence="S-9,,")])
    draft = stage_report(state, body, view, table)
    assert [f.status for f in draft.findings] == ["observed", "uncertain", "missing"]
    assert not draft.result().review.canApprove
    assert [(x.column, x.reason, x.canBlank) for x in draft.result().review.findings] == [
        (1, "required_missing", False)]
    with pytest.raises(InvalidModelOutput):
        validate_json(json.dumps(plan([dict(name="Count", type="number", required="true")]) | options),
                      tool, tool=True)


def test_pending_required_field_survives_revision_until_explicitly_relaxed():
    proposal = intake("propose_draft", plan(FIELDS) | {"skills": SKILLS}, {"selected_skills": []})
    pending = {"session:fleet": {"intake": proposal.model_dump(exclude_none=True)}}
    question = Question(desk="fleet", lang="en", mode="discover", prompt="Rename the report")
    context = discovery_context(question, "procurement", pending)
    assert context["pending"]["fields"][1]["required"] is True
    unmarked = [dict(name=f["name"], type=f["type"]) for f in FIELDS]
    args = plan(unmarked) | {"skills": SKILLS}
    assert intake("propose_draft", args, context).spec.fields[1].required
    assert not intake("propose_draft", args, {"selected_skills": []}).spec.fields[1].required
    unmarked[1]["required"] = False
    assert not intake("propose_draft", args, context).spec.fields[1].required
