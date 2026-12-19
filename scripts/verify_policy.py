import json
import sys
from pathlib import Path

cfg = json.load(sys.stdin)
services = cfg["services"]
test = sys.argv[1] in {"test", "gateway"}
if sys.argv[1] == "gateway":
    assert set(services["gateway"]["networks"]) == {"model", "provider"}
    assert cfg["networks"]["model"]["internal"]
    assert services["gateway"]["environment"]["AI_APPROVED"] == "false"
    assert services["worker"]["environment"]["MODEL_BACKEND"] == "openai"
    assert "model" in services["worker"]["networks"]
    assert "model" not in services["api"]["networks"]
    assert all("provider" not in s["networks"] for n, s in services.items() if n != "gateway")
for name, spec in services.items():
    assert (
        not spec.get("ports")
        and not spec.get("privileged")
        and "network_mode" not in spec
    )
    assert spec.get("read_only") is True and "ALL" in spec["cap_drop"]
    assert all("docker.sock" not in str(v) for v in spec.get("volumes", []))
    if name != "gateway":
        assert "OPENAI_API_KEY" not in str(spec) and "DEEPSEEK_API_KEY" not in str(spec)
    if not test:
        assert name not in {"seed", "idp", "import"}
        assert all(s not in str(spec) for s in ("qa.inc", "/fixtures", "/clock"))
if not test:
    assert services["api"]["environment"]["APP_MODE"] == "staging"
assert cfg["networks"]["data"]["internal"]
hk = Path("infra/policies/aws-hk.yaml").read_text().splitlines()
assert all(
    k in hk
    for k in (
        "external_egress: false",
        "voice: false",
        "model_backend: rules",
        "enabled: false",
    )
)
print("Compose policy validated", sys.argv[1])
