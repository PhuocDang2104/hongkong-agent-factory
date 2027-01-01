"""Server-selected bindings for read-only proposals. No model-supplied JSON paths."""
from dataclasses import dataclass

from pydantic import Field, TypeAdapter

from factory.application.ports.studio import Model, NodeData, Outcome, ParameterEdit, SupplierConfig
from factory.application.telemetry import trace_id
from factory.domain.report_rules import ReportRule, ReportRules, validate_fields
from factory.domain.supplier import execution_order
from .skill_registry import REPORT_PARAMETERS, TRACKER_PARAMETERS


CATALOG_VERSION = "studio-edits.v2.1"
EDIT_VERSION = 2
_FIELDS = SupplierConfig.model_json_schema()["properties"]
_RULES = TypeAdapter(ReportRules).json_schema()


class EditDevice(Model):
    """Effective server state plus the version and revision echoed by the client."""
    verified_edits_v2: bool = False
    version: int | None = None
    platform: str = "studio"
    phase: str = "idle"
    revision: int | None = Field(default=None, ge=0)
    baseRevision: int | None = Field(default=None, ge=0)
    columns: tuple[str, ...] = ()


@dataclass(frozen=True)
class ParameterSpec:
    field: str
    anchor: str
    unit: str | None
    effect: str
    columns: tuple[str, ...] = ()
    preview: bool = True

    @property
    def id(self):
        return self.field

    @property
    def operators(self):
        return ("set", "ge", "gt") if self.unit == "calendar_day" else ("set",)

    @property
    def permission(self):
        return "tracker.edit" if self.field in TRACKER_PARAMETERS else "report.edit"

    @property
    def schema(self):
        if self.field in REPORT_PARAMETERS:
            return {"type": "array", "maxItems": _RULES["maxItems"], "items": ReportRule.model_json_schema()}
        return {k: v for k, v in _FIELDS[self.field].items() if k not in {"default", "title"}}

    def describe(self):
        return {"id": self.id, "anchor": self.anchor, "schema": self.schema, "unit": self.unit,
                "operators": list(self.operators), "effect": self.effect, "preview": self.preview,
                "permission": self.permission}

    def read(self, workflow):
        if isinstance(workflow, SupplierConfig) and self.field in TRACKER_PARAMETERS:
            return getattr(workflow, self.field)
        if isinstance(workflow, NodeData) and workflow.skill == "tableReport" and self.field in REPORT_PARAMETERS:
            return [rule.model_dump() for rule in workflow.reportRules]
        raise ValueError("Unbound parameter")

    def compile(self, workflow, value, op="set"):
        """Build and revalidate a copy. A strict threshold cannot overflow the inclusive domain."""
        self.read(workflow)
        if op not in self.operators:
            raise ValueError("Unsupported comparison")
        data = workflow.model_dump() | {self.field: value}
        if isinstance(workflow, SupplierConfig):
            if self.anchor == "gmail" and not workflow.gmail:
                raise ValueError("Inactive reminder branch")
            updated = SupplierConfig.model_validate(data)
            if op == "gt":
                updated = SupplierConfig.model_validate(data | {self.field: value + 1})
            execution_order(updated)
            return updated
        updated = NodeData.model_validate(data)
        validate_fields(list(self.columns), updated.reportRules)
        return updated


def edit_block(workflow, actor: str, device: EditDevice) -> Outcome | None:
    tracker = isinstance(workflow, SupplierConfig)
    if not tracker and not (isinstance(workflow, NodeData) and workflow.skill == "tableReport"):
        return Outcome(kind="unsupported", reasonCode="unsupported_workflow", nextAction="view")
    roles = {"procurement"} if tracker else {"procurement", "atm", "compliance"}
    if not tracker and device.platform == "local":
        roles = {"local"}
    if actor not in roles:
        return Outcome(kind="policy_denied", reasonCode="edit_permission_required", nextAction="view")
    if (not device.verified_edits_v2 or device.version != EDIT_VERSION
            or device.platform not in ({"studio"} if tracker else {"studio", "local"})):
        return Outcome(kind="unsupported", reasonCode="edit_upgrade_required", nextAction="upgrade")
    if device.revision is None or device.revision != device.baseRevision:
        return Outcome(kind="stale", reasonCode="revision_changed", nextAction="refresh")
    if device.phase not in {"idle", "preview", "complete", "stopped"}:
        return Outcome(kind="policy_denied", reasonCode="review_locked", nextAction="review")
    if tracker:
        try:
            execution_order(workflow)
        except ValueError:
            return Outcome(kind="needs_input", reasonCode="incomplete_workflow", nextAction="repair")
    elif (not device.columns or any(not name.strip() for name in device.columns)
          or len(set(name.casefold() for name in device.columns)) != len(device.columns)):
        return Outcome(kind="needs_input", reasonCode="missing_columns", nextAction="select_columns")
    return None


def editable_parameters(workflow, actor: str, device: EditDevice) -> tuple[ParameterSpec, ...]:
    if edit_block(workflow, actor, device):
        return ()
    if isinstance(workflow, SupplierConfig):
        return tuple(ParameterSpec(key, *binding) for key, binding in TRACKER_PARAMETERS.items()
                     if workflow.gmail or binding[0] != "gmail")
    return tuple(ParameterSpec(key, *binding, columns=device.columns) for key, binding in REPORT_PARAMETERS.items())


def edit_catalog(workflow, actor: str, device: EditDevice):
    parameters = editable_parameters(workflow, actor, device)
    catalog = {"catalogVersion": CATALOG_VERSION, "parameters": [p.describe() for p in parameters]}
    if not parameters:
        block = edit_block(workflow, actor, device)
        if block:
            catalog["blocked"] = block.model_dump(exclude_none=True)
    return catalog


def outcome_payload(outcome: Outcome, **fields):
    details = outcome.model_dump(exclude_none=True)
    trace = trace_id()
    if isinstance(trace, str) and len(trace) == 32 and all(ch in "0123456789abcdef" for ch in trace):
        details.setdefault("traceId", trace)
    return {"catalogVersion": CATALOG_VERSION, "outcome": details, **fields}


def parameter_candidates(workflow: dict, edits: list) -> dict:
    """Resolve the model's IDs against the server's filtered view, never its supplied metadata."""
    catalog = workflow["editCapabilities"]
    if "blocked" in catalog:
        return outcome_payload(Outcome.model_validate(catalog["blocked"]))
    if catalog["catalogVersion"] != CATALOG_VERSION:
        return outcome_payload(Outcome(kind="stale", reasonCode="catalog_changed", nextAction="refresh"))
    available = {item["id"] for item in catalog["parameters"]}
    current = SupplierConfig.model_validate(workflow["config"])
    normalized = []
    changed = False
    for edit in edits:
        target = edit.get("target")
        if target in ("sign", "send", "approve", "verifySend", "reviewDraft", "reviewSheet", "checks"):
            return outcome_payload(Outcome(kind="policy_denied", reasonCode="manual_action_required",
                                           nextAction="review"))
        if (not isinstance(target, str) or target not in available or target not in TRACKER_PARAMETERS
                or set(edit) != {"op", "target", "value"}):
            return outcome_payload(Outcome(kind="unsupported", reasonCode="unsupported_parameter",
                                           nextAction="revise"))
        spec = ParameterSpec(target, *TRACKER_PARAMETERS[target])
        if edit["op"] not in spec.operators:
            return outcome_payload(Outcome(kind="unsupported", reasonCode="unsupported_operator",
                                           field=target, anchor=spec.anchor, nextAction="revise"))
        try:
            updated = spec.compile(current, edit["value"], edit["op"])
        except ValueError:
            unsupported = target == "language" and bool(edit["value"])
            return outcome_payload(Outcome(
                kind="unsupported" if unsupported else "needs_input",
                reasonCode="unsupported_language" if unsupported else "invalid_parameter_value",
                field=target, anchor=spec.anchor, nextAction="revise"))
        value = spec.read(updated)
        changed |= value != spec.read(current)
        normalized.append(ParameterEdit(target=target, value=value).model_dump())
    if not changed:
        return outcome_payload(Outcome(kind="no_change", reasonCode="already_configured", nextAction="view"))
    return outcome_payload(Outcome(kind="proposed", reasonCode="parameters_selected", nextAction="preview"),
                           parameterEdits=normalized, parameterOperations=edits)
