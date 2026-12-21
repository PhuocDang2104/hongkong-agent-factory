"""Fixture source adapters, contract reconciliation and the limited reminder projection."""

from datetime import date, datetime, timedelta
import re

from factory.domain.errors import require

from .decision import NUDGE, SUPPLIER
from .examples import CASES, DIRECTORY, HANDOFF


READERS = {"ariba@1": "ariba", "risk@2": "risk", "supplier@1": "supplier", "mail@1": "mail"}
KEYS = {"unit", "entity", "workspace", "supplier_id", "contract_version", "scope"}
STATUS = {
    "CLOSED": "Closed", "BLOCKED": "Blocked", "REVIEW": "Needs review",
    "WAITING": "Waiting", "READY_TO_SIGN": "Ready to sign", "SKIP": "Skipped", "DRAFT": "Draft",
}


def fresh(record, clock):
    try:
        now = datetime.fromisoformat(clock)
        read = datetime.fromisoformat(record["observed_at"])
        expires = datetime.fromisoformat(record["valid_until"])
        return record.get("verified") is True and now.tzinfo is not None and read <= now < expires
    except (TypeError, ValueError, KeyError):
        return False


def working_days(since, clock, calendar):
    try:
        start, end = date.fromisoformat(since), datetime.fromisoformat(clock).date()
        holidays = {date.fromisoformat(day) for day in calendar["holidays"]}
        weekend = set(calendar["weekend"])
        if not (calendar.get("verified") is True and weekend <= set(range(7))):
            return None
        if not 0 <= (end - start).days <= 3660:
            return None
        total = 0
        while start < end:
            start += timedelta(days=1)
            total += int(start.weekday() not in weekend and start not in holidays)
        return total
    except (TypeError, ValueError, KeyError):
        return None


def evidence(source, record, excerpt=""):
    key, version = record["record_key"], record["version"]
    return {
        "id": f"{key}@{version}", "source": source, "record_key": key, "version": version,
        "observed_at": record["observed_at"], "valid_until": record.get("valid_until"),
        "location": f"fixture://{source}/{key}/{version}", "reference_only": not excerpt,
        "excerpt": excerpt,
    }


def _source_key(source, alias):
    code = alias[2:]
    return {"ariba": f"CW-{code}", "risk": f"RA-{code}", "supplier": f"S-{int(code)}",
            "mail": f"TH-{code}"}[source]


def _identified(record, source, alias):
    return (
        isinstance(record, dict) and record.get("record_key") == _source_key(source, alias)
        and isinstance(record.get("version"), str) and re.fullmatch(r"[1-9]\d{0,8}", record["version"])
        and isinstance(record.get("observed_at"), str)
    )


def read(source, snap):
    records = {}
    for case in snap.get("cases", []):
        alias = case.get("case_ref")
        require(alias in CASES and alias not in records, "INVALID_CASE", 422)
        raw = case.get(source)
        record = raw if _identified(raw, source, alias) else {}
        # Staging fixture inputs are closed; project only the selected source.
        records[alias] = record
    return records


def join(snap, readers):
    joined = []
    for case in snap.get("cases", []):
        alias, keys = case["case_ref"], case.get("keys", {})
        records = {name: values.get(alias, {}) for name, values in readers.items()}
        key_ok = isinstance(keys, dict) and set(keys) == KEYS and all(keys.values())
        trusted = {
            name: key_ok and fresh(record, snap["clock"])
            and all(record.get(k) == keys[k] for k in KEYS)
            for name, record in records.items()
        }
        trusted["ariba"] = trusted["ariba"] and records["ariba"]["version"] == keys["contract_version"]
        if trusted["supplier"]:
            try:
                start = date.fromisoformat(records["supplier"]["effective_from"])
                trusted["supplier"] = start <= datetime.fromisoformat(snap["clock"]).date()
            except (TypeError, ValueError, KeyError):
                trusted["supplier"] = False
        joined.append({"case_ref": alias, "trusted": trusted, "records": records})
    return joined


def reconcile(item, snap, config):
    alias, valid, sources = item["case_ref"], item["trusted"], item["records"]
    ariba, risk, supplier = (sources[name] for name in ("ariba", "risk", "supplier"))
    status = ariba.get("status")
    active = supplier.get("active")
    gates = risk.get("gates")
    gates_ok = (
        isinstance(gates, list) and len(gates) == 3
        and all(value in ("PASS", "PENDING", "DECLINED", "HOLD", "COMPLETED") for value in gates)
    )
    valid_state = status in ("AWAITING_RISK", "AWAITING_SIGNATURE", "HOLD", "SIGNED", "CANCELLED")
    complete = valid["risk"] and gates_ok and gates == ["PASS"] * 3
    waiting = gates_ok and "PENDING" in gates
    owner = risk.get("owner_ref") if waiting and risk.get("owner_ref") in DIRECTORY else None
    days = working_days(risk.get("waiting_since"), snap["clock"], snap.get("calendar")) if waiting else None
    facts = {
        "closed": valid["ariba"] and status in ("SIGNED", "CANCELLED"),
        "blocked": (valid["ariba"] and status == "HOLD") or
                   (valid["risk"] and gates_ok and any(s in ("DECLINED", "HOLD") for s in gates)),
        "inactive": valid["supplier"] and active is False,
        "invalid": (not all(valid[s] for s in ("ariba", "risk", "supplier")) or not valid_state
                    or type(active) is not bool or not gates_ok
                    or any(sources[s].get("conflict") for s in ("ariba", "risk", "supplier"))
                    or (waiting and status == "AWAITING_SIGNATURE")),
        "observed": not config["rules_confirmed"],
        "unclear": gates_ok and "COMPLETED" in gates,
        "waiting": waiting,
        "ready": complete and active is True and status == "AWAITING_SIGNATURE",
        "other": True,
    }
    refs = []
    for source in ("ariba", "risk", "supplier", "mail"):
        if sources[source]:
            refs.append(evidence(source, sources[source]))
    result = SUPPLIER.evaluate(facts, [ref["id"] for ref in refs])
    decision = result["decision"]
    risk_label = "No verified result"
    if valid["risk"] and gates_ok:
        if "COMPLETED" in gates:
            risk_label = "Risk completed · outcome unknown"
        elif "DECLINED" in gates or "HOLD" in gates:
            risk_label = "Declined / hold"
        else:
            risk_label = f"{gates.count('PASS')}/3 passed"
    row = {
        **result, "case_ref": alias, "title": f"{alias} · Supplier Status", "status": STATUS[decision],
        "revision": f"{risk['record_key']}@{risk['version']}" if risk else None,
        "contract": status.replace("_", " ").title() if valid_state and valid["ariba"] else "Unverified",
        "risk": risk_label,
        "supplier": ("Active" if active else "Inactive")
                    if valid["supplier"] and type(active) is bool else "Unverified",
        "waiting_days": days if decision == "WAITING" else None,
        "step_id": f"gate-{gates.index('PENDING') + 1}" if decision == "WAITING" else None,
        "owner_ref": owner if decision == "WAITING" else None,
    }
    return row, refs


def project(rows):
    return [
        {key: row[key] for key in HANDOFF} for row in rows
        if row["decision"] == "WAITING" and row["owner_ref"] and row["step_id"]
    ]


def receive(snap):
    allowed = []
    for raw in snap.get("handoff", []):
        require(isinstance(raw, dict) and set(raw) == set(HANDOFF)
                and raw["case_ref"] in CASES, "HANDOFF_SCHEMA", 422)
        require(all(item["case_ref"] != raw["case_ref"] for item in allowed), "DUPLICATE_CASE", 422)
        allowed.append(raw)
    return allowed


def eligibility(item, snap, config):
    alias = item["case_ref"]
    token = snap.get("verified_steps", {}).get(alias, {})
    matched = bool(token) and all(item[field] == token.get(field) for field in HANDOFF)
    owner = token.get("owner_ref")
    target = snap.get("directory", {}).get(owner)
    calendar, clock = snap.get("calendar"), snap["clock"]
    wait = working_days(token.get("waiting_since"), clock, calendar)
    mail = snap.get("contacts", {}).get(alias) or {}
    identified = _identified(mail, "mail", alias)
    last = mail.get("last_sent")
    elapsed = working_days(last, clock, calendar) if last is not None else None
    trusted = (
        matched and wait is not None and owner in DIRECTORY and DIRECTORY[owner] == target
        and identified and fresh(mail, clock) and type(mail.get("replied")) is bool
        and "last_sent" in mail and (last is None or elapsed is not None)
        and f"{mail['record_key']}@{mail['version']}" in item["evidence_refs"]
    )
    refs = []
    if matched:
        for source, key, version in (
            ("handoff", "WAIT-" + alias[2:], item["revision"].split("@")[-1]),
            ("directory", "TEAM-RISK", "1"), ("calendar", "WORKDAYS", "1"),
        ):
            refs.append(evidence(source, {"record_key": key, "version": version, "observed_at": clock}))
    if identified:
        refs.append(evidence("mail", mail))
    facts = {
        "unverified": not trusted, "new_reply": mail.get("replied") is True,
        "too_early": wait is not None and wait < config["wait_days"],
        "recent": elapsed is not None and elapsed < config["repeat_days"], "eligible": trusted,
    }
    result = NUDGE.evaluate(facts, [ref["id"] for ref in refs])
    row = {
        **result, "case_ref": alias, "title": f"{alias} · Next-Step Nudger",
        "status": STATUS[result["decision"]], "waiting_days": wait, "since_last_contact": elapsed,
        "owner_ref": owner if matched else None, "step_id": token.get("step_id") if matched else None,
        "revision": token.get("revision") if matched else None,
    }
    return row, refs


def reminder(row, handoff):
    alias, wait = row["case_ref"], row["waiting_days"]
    return {
        "case_ref": alias, "target": DIRECTORY[row["owner_ref"]], "channel": "internal_email",
        "revision": row["revision"], "evidence_refs": row["evidence_refs"], "source_handoff": handoff,
        "subject": f"{alias} — Cập nhật bước đánh giá còn chờ",
        "body": (f"Chào anh/chị, hồ sơ {alias} đã chờ bước đánh giá cuối được {wait} ngày làm việc. "
                 "Anh/chị vui lòng cập nhật tiến độ hoặc cho biết tài liệu cần bổ sung "
                 "để bên Procurement phối hợp. Cảm ơn anh/chị."),
    }
