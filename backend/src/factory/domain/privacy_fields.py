"""Schema evidence and equality keys for recognizers. No vocabulary from uploaded records."""
import re
import unicodedata


def _words(label: str) -> str:
    label = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", label)
    plain = unicodedata.normalize("NFKD", label.casefold().replace("đ", "d"))
    return re.sub(r"[\W_]+", " ", "".join(c for c in plain if not unicodedata.combining(c))).strip()


_RULES = (
    ("SECRET", r"api ?key|authorization|pass(?:word|wd|code)|secret(?: key)?|(?:access |refresh |id )?token|"
               r"otp|pin|cvv|cvc|credentials?|headers|private key|cookie|mat khau|ma xac thuc|密碼|密码|驗證碼|验证码"),
    ("HKID", r"hk ?id|hong kong (?:id|identity card)|(?:香港)?身[份分][證证]"),
    ("ID", r"cccd|cmnd|can cuoc(?: cong dan)?|national id|passport|ho chieu|identity card|護照|护照"),
    ("PHONE", r"phone|mobile|cell(?: phone)?|telephone|tel|sdt|dien thoai|di dong|手機|手机|電話|电话"),
    ("EMAIL", r"e ?mail(?: address)?|thu dien tu|電郵|邮箱|郵箱"),
    ("ACCOUNT", r"(?:bank )?account(?: (?:no|number))?|iban|credit card|debit card|so tai khoan|stk|"
                r"ngan hang|帳號|账号|銀行賬戶|银行账户|銀行卡號|银行卡号"),
    ("ADDRESS", r"(?:(?:billing|mailing|home|shipping|street|residential|delivery) )?address|dia chi|住所|地址|住址"),
    ("PERSON", r"(?:full|first|middle|last|given|contact|personal|legal|customer|client|employee|beneficiary|"
               r"recipient|holder|person|account holder) name|surname|ho (?:va )?ten|ten (?:khach hang|nhan vien|"
               r"nguoi nhan|chu tai khoan)|姓名|客戶姓名|客户姓名|收件人"),
    ("AMOUNT", r"amount|balance|budget|subtotal|total|price|currency|payment amount|revenue|cost|salary|"
               r"gia tri|so tien|tong(?: tien)?|thanh tien|don gia|doanh thu|so du|金額|金额|總額|总额|餘額|余额"),
    ("REFERENCE", r"invoice|purchase order|order|contract|ticket|transaction|payment|reference|ref|sku|"
                  r"don hang|hoa don|hop dong|giao dich|訂單|订单|發票|发票|合同"),
)
# A bounded suffix permits namespaces like customer.billing.mobile_number. Strong private fields
# are checked before any monetary hint, so naming a column 'phone amount' cannot whitelist it.
_PATTERNS = [(kind, re.compile(rf"(?:^| |(?<=[\u3400-\u9fff]))(?:{rule})(?=$| |[\u3400-\u9fff])"))
             for kind, rule in _RULES]
CURRENCY = r"vnd|kvnd|hkd|usd|eur|gbp|cny|jpy|sgd|dong|元|港元|美元"
_PROTOCOL = re.compile(
    r"(?:(?:schema |api |workflow |model )?version|revision|timestamp|(?:created|updated|expires|"
    r"started|finished) at)(?: ms| seconds)?|(?:tool call|call|request|workflow|step|node|trace|"
    r"observation|span|thread|message|agent|project|run|response) id"
)


def field_kind(field: str) -> str:
    """Classify a column or API field. Keep free text and generic tool keys such as 'name' untyped."""
    if not field or len(field) > 96:
        return ""
    words = _words(field)
    if _PROTOCOL.fullmatch(words):
        return "PROTOCOL"
    for kind, pattern in _PATTERNS:
        if pattern.search(words):
            if kind == "ACCOUNT" and words.endswith("holder name"):
                continue
            return kind
    if re.fullmatch(r"(?:po|pr)(?: (?:no|id|number|code))?", words):
        return "REFERENCE"
    if re.fullmatch(CURRENCY, words):
        return "AMOUNT"
    return ""


def record_kinds(keys) -> dict[str, str]:
    """Infer a generic name only in a record with personal evidence, never from a tool envelope."""
    kinds = {key: field_kind(key) for key in keys}
    if {"ID", "HKID", "EMAIL", "PHONE", "PERSON", "ADDRESS"}.intersection(kinds.values()):
        if not any(key.casefold() in {"function", "arguments", "parameters", "tool_calls", "input_schema"}
                   for key in kinds):
            for key in kinds:
                if _words(key) in {"name", "ten"}:
                    kinds[key] = "PERSON"
    return kinds


def canonical(kind: str, raw: str) -> str:
    """Run-local deduplication key. Consumers must scope by both kind and run, never log this value."""
    value = unicodedata.normalize("NFKC", raw.strip())
    if kind in {"HKID", "ID", "ACCOUNT", "PHONE"}:
        return re.sub(r"[\s().-]", "", value).casefold()
    if kind == "EMAIL":
        local, sep, domain = value.rpartition("@")
        return local + sep + domain.casefold()
    return " ".join(value.casefold().split())
