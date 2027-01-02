"""Sensitive identity tokens shared by Studio inputs and supplier approvals."""
import re


# Keep in sync with supplier/privacy.ts. Do not depend on a valid check digit.
# A compact ID needs a field boundary or identity label. Descriptive labels
# end at a delimiter and cannot consume another field, line, number or mask.
_BODY = r"[A-Za-z]{1,2}[ \t-]?[0-9]{6}"
_HKID = re.compile(rf"(?<![A-Za-z0-9]){_BODY}[ \t]*[(（][ \t]*[0-9Aa][ \t]*[)）]")
_COMPACT = rf"{_BODY}[ \t-]?[0-9Aa](?![A-Za-z0-9])"
_STANDALONE = re.compile(rf"^([ \t]*){_COMPACT}(?=[ \t]*\r?$)", re.M)
_LABELLED = re.compile(
    r"((?<![A-Za-z])(?:HK[ \t]*ID|Hong Kong (?:ID|Identity Card)|香港身[份分]證)"
    r"(?:(?:[ \t]*(?:No\.?|Number|號碼?))?(?:[ \t]*[：:#])?|(?=[ \t(（])[^\r\n0-9,;|：:#/，；\[\]]{1,64}[：:#])"
    rf"[ \t]*){_COMPACT}", re.I | re.ASCII,
)


def mask_identity(text: str) -> str:
    labelled = _LABELLED.sub(r"\1[masked]", _HKID.sub("[masked]", text))
    return _STANDALONE.sub(r"\1[masked]", labelled)
