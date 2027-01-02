"""Synthetic, cross-domain tests. No customer records or external model calls."""
import json

import pytest

from factory.domain.privacy import canonical, field_kind, mask_identity, protect_text
from factory.domain.privacy_entities import named_entities


@pytest.mark.parametrize(("field", "expected"), [
    ("buyer.accountNumber", "ACCOUNT"), ("recipientPhone", "PHONE"), ("Số tiền (VND)", "AMOUNT"),
    ("Tổng thanh toán", "AMOUNT"), ("香港身份證號碼", "HKID"), ("訂單號碼", "REFERENCE"),
    ("passport_no", "ID"), ("Họ và tên", "PERSON"), ("SĐT", "PHONE"), ("收件地址", "ADDRESS"),
    ("accessToken", "SECRET"), ("key_metric", ""), ("name", ""), ("Country", ""), ("max_tokens", ""),
])
def test_schema_evidence(field, expected):
    assert field_kind(field) == expected


@pytest.mark.parametrize("label", ["HKID is ", "香港身份證為", "HK ID no. ", "Hong Kong ID: "])
def test_typed_identifiers_have_one_key_despite_variations(label):
    values = {}

    def token(kind, raw):
        return values.setdefault((kind, canonical(kind, raw)), f"[{kind}_{len(values)}]")

    assert protect_text(label + "rT286452a", replace=token) == label + "[HKID_0]"
    assert protect_text("RT-286452（A）", replace=token) == "[HKID_0]"
    assert protect_text("RT 286452 a", field="HKID", replace=token) == "[HKID_0]"
    assert protect_text("rt286453a", field="HKID", replace=token) == "[HKID_1]"
    assert mask_identity("PO-2823567") == "PO-2823567"
    assert mask_identity(label + "PO-2823567") == label + "[masked]"


def test_numeric_type_evidence_and_unknowns():
    seen = []

    def remember(kind, raw):
        seen.append((kind, raw))
        return f"[{kind}_1]"

    value = "32567183"
    for text in ["Paid " + value + " HKD", "Tổng tiền: " + value, "金額：" + value,
                 "HK$ " + value, "12.345.678 VND", "2026-07-02"]:
        assert protect_text(text, replace=remember) == text
    assert protect_text(value, field="invoice total", replace=remember) == value
    assert protect_text(value, field="contact phone", replace=remember) == "[PHONE_1]"
    assert protect_text(value, field="parameter", replace=remember) == "[UNKNOWN_1]"
    assert seen == [("PHONE", value), ("UNKNOWN", value)]


@pytest.mark.parametrize(("text", "kind", "value"), [
    ("The patient Blair Green checked in.", "PERSON", "Blair Green"),
    ("Họ và tên: Trần Thanh Tâm", "PERSON", "Trần Thanh Tâm"),
    ("姓名：林曉鋒，狀態正常", "PERSON", "林曉鋒"),
    ("Vui lòng gửi tới địa chỉ: 15 Đường Ví Dụ", "ADDRESS", "15 Đường Ví Dụ"),
    ("Home address: 48 Sample Road", "ADDRESS", "48 Sample Road"),
    ("住址：中環測試街十號。", "ADDRESS", "中環測試街十號"),
])
def test_entity_offsets_are_original_text_spans(text, kind, value):
    assert [(text[a:b], tag) for a, b, tag in named_entities(text)] == [(value, kind)]
    sanitized = protect_text(text)
    assert sanitized == text.replace(value, "[masked]")
    assert protect_text(sanitized) == sanitized


def test_recursive_protection_does_not_vault_secrets_or_rewrite_opaque_protocol_ids():
    original = {
        "name": "run_tool",
        "id": "ac120000-6789-4210-8076-0a0567809271",
        "signature_id": "ab12345678fedcba" * 4,
        "arguments": json.dumps({"email": "client@example.test", "mobile_number": 43128706,
                                 "invoice_total": 43128706, "headers": {"token": "test-secret"}}),
        "notes": ["Bearer test-secret", "otp=123456", "password: test-secret"],
        "url": "https://demo.test/book?token=test-secret&gid=6478976543",
    }
    seen = []

    def token(kind, raw):
        seen.append((kind, raw))
        return f"[{kind}_ABCDEFGH]"

    safe = protect_text(json.dumps(original), replace=token)
    result = json.loads(safe)
    for key in ("name", "id", "signature_id"):
        assert result[key] == original[key]
    assert sorted(seen) == [("EMAIL", "client@example.test"), ("PHONE", "43128706")]
    assert "test-secret" not in safe and "123456\"" not in safe
    assert result["url"] == "https://demo.test/book?gid=6478976543"
    assert json.loads(result["arguments"])["invoice_total"] == 43128706
    assert protect_text(safe, replace=token) == safe


def test_json_safe_documents_remain_byte_identical_and_duplicates_are_rejected():
    doc = '{ "name": "Create order", "desc": "保留", "ref": "ref1234567890v", "max_tokens": 8192 }\n'
    assert protect_text(doc) == doc
    assert protect_text('{"note":"email@example.test", "note":"ok"}') == "[masked]"
    assert protect_text('{"a@example.test":1,"b@example.test":2}') == "[masked]"


def test_structured_data_respects_headers_and_quoting():
    source = "Name,Address,Phone,Total,Order ID\r\nPat Doe,\"10 West Road, City\",23458910,23458910,KC123456A"
    result = protect_text(source)
    assert result == "Name,Address,Phone,Total,Order ID\r\n[masked],[masked],[masked],23458910,KC123456A"
    assert protect_text(result) == result
    assert protect_text("姓名\t金額\n王東\t12345678") == "姓名\t金額\n[masked]\t12345678"


@pytest.mark.parametrize(("raw", "expected"), [
    ("[1] Value\n[2] 45678901", "[1] Value\n[2] [UNKNOWN_ABCDEFGH]"),
    ("[1] Value | Amount\n[2] 12345678 | 12345678", "[1] Value | Amount\n[2] [UNKNOWN_ABCDEFGH] | 12345678"),
    ("[1] Phone | HKID | Amount\r\n[2] 45678901 | AB1234567 | 45678901\r\n",
     "[1] Phone | HKID | Amount\r\n[2] [PHONE_ABCDEFGH] | [HKID_ABCDEFGH] | 45678901\r\n"),
    ("[Sheet Demo]\nA1: Total | C1: HKID\nA2: 12345678 | C2: AB9876543\nC3: AZ654321A",
     "[Sheet Demo]\nA1: Total | C1: HKID\nA2: 12345678 | C2: [HKID_ABCDEFGH]\nC3: [HKID_ABCDEFGH]"),
    ("Phone\n45678901", "Phone\n[PHONE_ABCDEFGH]"),
    ("Value\n45678901", "Value\n[UNKNOWN_ABCDEFGH]"),
    ("Amount\n45678901", "Amount\n45678901"),
])
def test_attachment_coordinates_remain_available_to_clarification_and_evidence(raw, expected):
    def token(kind, _):
        return f"[{kind}_ABCDEFGH]"

    assert protect_text(raw, replace=token) == expected
    assert protect_text(expected, replace=token) == expected


def test_generic_name_inference_uses_siblings_and_respects_nested_tool_envelopes():
    data = {"name": "match_contacts", "arguments": [{"name": "Tara Doyle", "mobile": "30786512"},
                                                     {"name": "Mẫu", "price": 30000000}]}
    result = json.loads(protect_text(json.dumps(data)))
    assert result["name"] == "match_contacts"
    assert result["arguments"][0] == {"name": "[masked]", "mobile": "[masked]"}
    assert result["arguments"][1] == data["arguments"][1]
    assert protect_text("[1] Name | Phone\n[2] Mike Doe | 30786512") == "[1] Name | Phone\n[2] [masked] | [masked]"


def test_only_numeric_protocol_values_may_bypass_ambiguous_number_detection():
    version = {"version": 20261012, "timestamp": 1781210400123, "workflow_id": "76543210",
               "createdAt": 1781210400.125}
    raw = version | {"id": "76543210", "value": 1781210400, "trace_id": "HKID: DD654321(2)"}
    safe = json.loads(protect_text(json.dumps(raw)))
    assert {k: safe[k] for k in version} == version
    assert safe["id"] == safe["value"] == "[masked]"
    assert safe["trace_id"] == "HKID: [masked]"
