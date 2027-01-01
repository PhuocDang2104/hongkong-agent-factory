"""Only the fixed bundle compiled from Studio may run. No model code or credentials."""
import json
import subprocess

from factory.application.services.teaching import Unavailable

BUNDLE = "/app/checks/evaluate.mjs"


def evaluate_studio(graph, batches, timeout):
    if timeout <= 0:
        raise Unavailable("ACCEPTANCE_TIMEOUT")
    try:
        result = subprocess.run(
            ["/usr/local/bin/node", "--permission", "--allow-fs-read=" + BUNDLE,
             "--disable-proto=throw", "--max-old-space-size=48", BUNDLE],
            input=json.dumps({"graph": graph, "batches": batches}).encode(),
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=min(3, timeout),
            env={}, cwd="/", check=True)
        outcomes = json.loads(result.stdout)
        if not isinstance(outcomes, list) or len(outcomes) != len(batches):
            raise ValueError("Invalid runner response")
        return outcomes
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        raise Unavailable("STUDIO_EVALUATION_UNAVAILABLE") from exc
