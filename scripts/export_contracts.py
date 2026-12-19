from pathlib import Path
import json
from factory.entrypoints.api import app
from factory.entrypoints.http.schemas import RunEvent, Graph, Decision
from factory.domain.workflow import template


def write(path, value):
    file = Path(path)
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(
        json.dumps(value, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    )


write("contracts/openapi.json", app.openapi())
write("contracts/events/event.json", RunEvent.model_json_schema())
write("contracts/schemas/graph.json", Graph.model_json_schema())
write("contracts/schemas/decision.json", Decision.model_json_schema())
write(
    "contracts/examples/handoff.json",
    RunEvent(
        run_id="example",
        seq=3,
        kind="handoff.created",
        case_ref="TF-1044",
        from_desk="desk.bong",
        to_desk="desk.com",
    ).model_dump(exclude_none=True),
)
write(
    "fixtures/trade_hk/workflow.v3.json", Graph.model_validate(template()).model_dump()
)
