"""A reusable, data-only execution skill. A blank amount differs from the number zero."""
from .sheets import ensure


def partition(rows, required):
    complete, exceptions = [], []
    for row in rows:
        missing = [k for k in required if row.get(k) is None
                   or isinstance(row[k], str) and not row[k].strip()]
        if missing:
            exceptions.append({"row": row, "missing": missing})
        else:
            complete.append(row)
    return complete, exceptions


def split_source(catalog, design):
    ensure(design.source in catalog["tables"], "MISSING_SOURCE")
    source = catalog["tables"][design.source]
    fields = source["fields"]
    required = design.required
    ensure(set(required) <= fields.keys() and len(set(required)) == len(required), "BAD_REQUIRED_FIELDS")
    for step in design.steps:
        if step.skill == "compute" and len(step.args) == 4:
            left, _, right, _ = step.args
            operands = {left, right.removeprefix("$")} & fields.keys()
            ensure(operands <= set(required), "INCLUDE_NUMERIC_SOURCE_FIELDS_IN_REQUIRED")
    complete, exceptions = partition(source["rows"], required)
    return catalog | {"tables": catalog["tables"] | {design.source: source | {"rows": complete}}}, exceptions


def verify_partition(rows, required):
    """Exercise the generated rule on copies, even for a source without missing values."""
    if not required:
        return True
    full = dict.fromkeys(required, 0)
    for field in required:
        good, bad = partition([full, full | {field: None}, full | {field: ""}], required)
        if good != [full] or [r["missing"] for r in bad] != [[field], [field]]:
            return False
    good, bad = partition(rows, required)
    return len(good) + len(bad) == len(rows)
