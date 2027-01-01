"""Validate provider JSON locally before a tool, reviewer or caller can consume it."""
import json
import math
import re

from jsonschema import Draft202012Validator
from pydantic import ValidationError
from referencing import Registry
from referencing.exceptions import Unresolvable


class ValidatedContract(dict):
    """A serializable provider contract with an optional local Pydantic validator."""

    def __init__(self, contract, validator):
        super().__init__(contract)
        self.validator = validator


def typed_format(name, model, schema=None):
    """Keep the typed contract when attaching narrower per-request schema constraints."""
    return ValidatedContract({"type": "json_schema", "name": name, "strict": True,
                              "schema": schema if schema is not None else model.model_json_schema()}, model)


class InvalidModelOutput(ValueError):
    """The code and path may be shown to the model. Never include values or provider diagnostics."""

    def __init__(self, code: str, path: str = "$"):
        self.code = code
        self.path = path
        super().__init__(f"{code} at {path}")


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise InvalidModelOutput("duplicate_key")
        result[key] = value
    return result


def check_visible_reply(text, context_keys):
    """Block a copy of the internal envelope even when reformatted, fenced or partially rewritten."""
    if not context_keys or not isinstance(text, str) or "{" not in text:
        return
    keys = set(re.findall(r'"([a-zA-Z_][a-zA-Z_0-9]*)"\s*:', text)).intersection(context_keys)
    # A person can ask for ordinary JSON. Match the current request's internal structure.
    if "latest_user_message" in keys and len(keys) >= 3 or len(keys) >= 5:
        raise InvalidModelOutput("context_echo")


def _number(value):
    number = float(value)
    if not math.isfinite(number):
        raise InvalidModelOutput("invalid_number")
    return number


def _field_path(error):
    # User-chosen dictionary keys can contain private or adversarial text. Only
    # report a name from the server's own properties, never an unknown extra key.
    schema_path = list(error.absolute_schema_path)
    fields = {b for a, b in zip(schema_path, schema_path[1:]) if a == "properties"}
    parts = list(error.absolute_path)
    if error.validator == "required" and isinstance(error.instance, dict):
        for name in error.validator_value:
            if name not in error.instance:
                fields.add(name)
                parts.append(name)
                break
    path = "$"
    for part in parts[:12]:
        if isinstance(part, int):
            path += f"[{part}]"
        elif part in fields and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,47}", part):
            path += "." + part
        else:
            break
    return path


def validate_json(raw, contract, *, tool=False):
    """Apply the original contract even if the provider only supports JSON mode."""
    if not isinstance(raw, str):
        raise InvalidModelOutput("invalid_json")
    try:
        value = json.loads(raw, object_pairs_hook=_unique, parse_float=_number, parse_constant=_number)
    except InvalidModelOutput:
        raise
    except (ValueError, RecursionError):
        raise InvalidModelOutput("invalid_json") from None

    schema = contract.get("parameters" if tool else "schema")
    if (tool or contract.get("type") == "json_object") and not isinstance(value, dict):
        raise InvalidModelOutput("object_required")
    if schema is not None:
        # Supplying an empty registry forbids implicit remote retrieval while
        # retaining local Pydantic $defs and fragment references.
        validator = Draft202012Validator(schema, registry=Registry())
        try:
            error = next(validator.iter_errors(value), None)
        except Unresolvable:
            raise ValueError("Unresolvable model output schema") from None
        except RecursionError:
            raise InvalidModelOutput("too_deep") from None
        if error is not None:
            raise InvalidModelOutput(str(error.validator or "invalid_schema"), _field_path(error))

    # JSON Schema cannot express every cross-field rule enforced by an adapter.
    if isinstance(contract, ValidatedContract):
        try:
            contract.validator.model_validate_json(raw)
        except ValidationError:
            raise InvalidModelOutput("invalid_combination") from None
    return value
