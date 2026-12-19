import ast
import json
import sys
from pathlib import Path
from factory.entrypoints.api import app
from factory.entrypoints.http.schemas import RunEvent


def test_contract():
    assert app.openapi() == json.loads(Path("contracts/openapi.json").read_text())
    assert RunEvent.model_json_schema() == json.loads(Path("contracts/events/event.json").read_text())
    assert not any("/demo/" in getattr(r, "path", "") for r in app.routes)
    RunEvent.model_validate_json(Path("contracts/examples/handoff.json").read_text())


def test_dependencies():
    for layer in ["domain", "application"]:
        for file in Path("backend/src/factory", layer).rglob("*.py"):
            for node in ast.walk(ast.parse(file.read_text())):
                if isinstance(node, ast.ImportFrom):
                    if node.level:
                        assert node.level <= len(file.relative_to("backend/src/factory").parts) - 1
                        continue
                    imports = [node.module]
                elif isinstance(node, ast.Import):
                    imports = [alias.name for alias in node.names]
                else:
                    continue
                for module in imports:
                    if layer == "application" and module.startswith("factory.domain."):
                        continue
                    assert module.split(".")[0] in sys.stdlib_module_names, (file, module)
