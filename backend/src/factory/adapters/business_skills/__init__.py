"""Read trusted, bundled playbooks only. The client never supplies paths or code."""
from functools import cache
from importlib.resources import files

# Only installed, reviewed packages are discoverable. Source and execution IDs
# are prerequisites, not permission to read anything outside the current catalog.
PACKAGES = {
    "invoice-reconciliation": ("sheet", ["orders"], ["read", "compute", "filter", "select", "output"]),
    "table-analysis": ("sheet", [], ["read", "output"]),
    "studio-workflow": ("studio", [], []),
}


@cache
def playbooks():
    result = {}
    for name, (runtime, sources, requires) in PACKAGES.items():
        raw = files(__package__).joinpath(name, "SKILL.md").read_text(encoding="utf-8")
        _, header, body = raw.split("---", 2)
        fields = dict(line.split(": ", 1) for line in header.strip().splitlines())
        if fields["name"] != name:
            raise ValueError("BUSINESS_SKILL_NAME")
        result[name] = {"runtime": runtime, "version": 1, "sources": sources, "requires": requires,
                        "description": fields["description"],
                        "instructions": body.strip()}
    return result
