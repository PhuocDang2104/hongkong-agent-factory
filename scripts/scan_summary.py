from collections import Counter
import json
from pathlib import Path
import sys

block = False
for name in ("source", *(sys.argv[2:] or ["web", "base", "backend"])):
    report = json.loads((Path(sys.argv[1]) / (name + ".json")).read_text())
    findings = [
        v for entry in report["Results"] for v in entry.get("Vulnerabilities", [])
    ]
    secrets = sum(len(entry.get("Secrets", [])) for entry in report["Results"])
    outstanding = [v for v in findings if v["Severity"] in ("CRITICAL", "HIGH")]
    print(
        name,
        "secrets",
        secrets,
        "severity",
        dict(Counter(v["Severity"] for v in findings)),
    )
    for dependency, count in Counter(v["PkgName"] for v in outstanding).items():
        print(" ", dependency, count)
    if secrets or any(
        v["Severity"] == "CRITICAL" or v.get("FixedVersion") for v in outstanding
    ):
        block = True
print("Security review required" if block else "Scan gate clear")
if block:
    sys.exit(3)
