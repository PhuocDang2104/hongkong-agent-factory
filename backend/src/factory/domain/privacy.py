"""Sensitive identity tokens shared by Studio inputs and supplier approvals."""
import re


# Redact even mistyped check digits. Require a label for compact numbers, as
# unlabelled alphanumeric references often share that shape.
_BODY = r"[A-Za-z]{1,2}[ \t-]?[0-9]{6}"
_HKID = re.compile(rf"(?<![A-Za-z0-9]){_BODY}[ \t]*[(（][ \t]*[0-9Aa][ \t]*[)）]")
_LABELLED = re.compile(
    rf"((?<![A-Za-z])(?:HK[ \t]*ID|Hong Kong Identity Card|香港身[份分]證)"
    rf"(?:[ \t]*(?:No\.?|Number|號碼?))?[ \t]*[：:#]?[ \t]*)"
    rf"{_BODY}[ \t-]?[0-9Aa](?![A-Za-z0-9])", re.I | re.ASCII,
)


def mask_identity(text: str) -> str:
    return _LABELLED.sub(r"\1[masked]", _HKID.sub("[masked]", text))
