"""Read-only procurement fixtures. Only pre-masked, procurement-visible facts are projected."""

# SAP Ariba export: agreement -> supplier key, document type, stage, days waiting.
ARIBA = {
    "26001": ("341", "Storage maintenance", "Final", 39),
    "26002": ("342", "Network equipment", "Final", 34),
    "26003": ("343", "Branch fit-out", "Final", 28),
    "26004": ("344", "Payment gateway support", "Draft", 24),
    "26005": ("345", "ATM cash cassettes", "Final", 18),
    "26006": ("346", "Office supplies", "Final", 14),
    "26007": ("347", "Cloud backup service", "Final", 10),
    "26008": ("348", "Data centre cooling", "Final", 5),
    "26009": ("341", "Storage expansion", "Final", 3),
    "26010": ("349", "IT service desk", "Final", 1),
}
# Asynchronous assessments have independent versions. A late old result cannot clear a newer hold.
ASSESSMENTS = (
    ("26001", 2, "In review"), ("26001", 1, "Cleared"), ("26002", 3, "Cleared"),
    ("26003", 1, "Cleared"), ("26004", 1, "Cleared"), ("26005", 2, "Expired"),
    ("26007", 1, "Blocked"), ("26008", 1, "In review"), ("26009", 2, "Cleared"),
    ("26010", 1, "Cleared"),
)
SUPPLIERS = {
    "341": ("Lotus Storage", True), "342": ("Blue River Networks", True),
    "343": ("Bamboo Interiors", False), "344": ("Delta Payments", True),
    "345": ("Harbor ATM", True), "346": ("Orchid Office", True),
    "347": ("Mekong Vault", True), "348": ("Cedar Cooling", True),
    "349": ("Lantern Systems", True),
}
THREADS = {
    "26001": "Review started. No update on security evidence since the last reminder.",
    "26002": "Supplier returned final terms. Procurement asked to confirm the signing window.",
    "26003": "Supplier asked to renew its registration. Master data confirmation is pending.",
    "26004": "Legal requested revised liability clauses. The latest copy is still a draft.",
    "26005": "A renewal was requested. Prior assessment reached its expiry date.",
    "26006": "Procurement requested an assessment reference. No reference was returned.",
    "26007": "Risk requested remediation evidence and put onboarding on hold.",
    "26008": "The evidence pack is under review. The next update is due on Friday.",
    "26009": "Procurement requested a date for a manual final check.",
    "26010": "Final terms returned. A manual signing review remains outstanding.",
}
CONTACTS = {
    "Risk": ("Mai Linh", "risk"), "Procurement": ("Minh An", "procurement"),
    "Supplier operations": ("Gia Han", "supplier-operations"), "Legal": ("Bao Anh", "legal"),
}


def documents(include_mail: bool) -> dict[str, str]:
    """Provider input is limited to fixed, de-identified annotations. No user or supplier values."""
    docs = {f"AR-{key}": f"Agreement covers {topic.lower()}. Document stage is {stage.lower()}."
            for key, (_, topic, stage, _) in ARIBA.items()}
    docs.update({"active": "Supplier register confirms current registration.",
                 "inactive": "Supplier registration inactive. Renewal pending."})
    if include_mail:
        docs.update({"EM-" + key: value for key, value in THREADS.items()})
    return docs


def gate(active, risk, stage):
    if not active:
        return "On hold", "Supplier operations", "Verify supplier registration"
    if risk == "Missing":
        return "Missing data", "Risk", "Locate the missing assessment"
    if risk == "Expired":
        return "On hold", "Risk", "Renew the expired assessment"
    if risk == "Blocked":
        return "On hold", "Risk", "Check the remediation plan"
    if risk != "Cleared":
        return "Awaiting review", "Risk", "Request a risk review update"
    if stage != "Final":
        return "Awaiting terms", "Legal", "Confirm the final contract terms"
    return "Ready to sign", "Procurement", "Review for manual signature"


def source(system, key, summary):
    return {"system": system, "id": key, "summary": summary, "url": "/api/v1/studio/tracker/source/" + key}


def excerpt(reference):
    kind, key = reference.split("-", 1)
    if kind == "AR" and key in ARIBA:
        supplier_id, topic, stage, age = ARIBA[key]
        return f"VN-{supplier_id} · {topic} · {stage} · {age} days waiting"
    if kind == "RK":
        records = [f"v{v} · {status}" for ref, v, status in ASSESSMENTS if ref == key]
        return " / ".join(records) or "No matching risk assessment."
    if kind == "VN" and key in SUPPLIERS:
        name, active = SUPPLIERS[key]
        return f"{name} · {'Active' if active else 'Inactive'} · Account •••• masked"
    return THREADS.get(key, "") if kind == "EM" else ""


def reconcile(config, notes):
    rows = []
    for key, (supplier_id, topic, stage, days) in ARIBA.items():
        version, risk = max(((v, state) for ref, v, state in ASSESSMENTS if ref == key),
                            default=(0, "Missing"))
        supplier, active = SUPPLIERS[supplier_id]
        status, team, step = gate(active, risk, stage)
        owner = f"{CONTACTS[team][0]} · {team}"
        ready = status == "Ready to sign"
        if (days < config.minDays or (config.activeOnly and not active)
                or (config.readyOnly and not ready) or config.owner.strip().casefold() not in owner.casefold()):
            continue
        ref = "AR-" + key
        registry = "Active" if active else "Inactive"
        sources = [
            source("SAP Ariba", ref, f"{topic} · {stage}. " + notes.get(ref, f"Supplier VN-{supplier_id}.")),
            source("Risk platform", "RK-" + key,
                   f"{risk} · assessment v{version} for {ref}" if version else f"No assessment found for {ref}"),
            source("Supplier register", "VN-" + supplier_id,
                   f"{supplier} · {registry}. " + notes.get(registry.lower(), "Account •••• masked.")),
        ]
        mail = "EM-" + key
        if config.mail and key in THREADS:
            sources.append(source("Email", mail, notes.get(mail, THREADS[key])))
        rows.append({"id": ref, "supplier": supplier, "contract": f"{topic} · {stage}", "risk": risk,
                     "active": active, "days": days, "owner": owner, "status": status, "ready": ready,
                     "next": step, "sources": sources})
    rows.sort(key=lambda row: row["supplier"].casefold() if config.sort == "supplier" else -row["days"])
    return rows[:config.limit]


def reminder(row, language):
    name, team = row["owner"].split(" · ")
    key, supplier, days = row["id"], row["supplier"], row["days"]
    if language == "vi":
        subject = f"{key} · Cập nhật hồ sơ {supplier}"
        body = (f"Chào {name},\n\nHồ sơ {key} của {supplier} đang chờ {days} ngày. "
                f"Trạng thái hiện tại là {row['status']}. "
                "Bạn vui lòng cập nhật tiến độ và thời gian dự kiến hoàn tất bước tiếp theo nhé."
                "\n\nCảm ơn bạn,\nBộ phận Mua sắm")
    else:
        subject = f"{key} · Follow-up on {supplier}"
        body = (f"Hi {name},\n\n{supplier} ({key}) has been waiting for {days} days. "
                f"Next step — {row['next'].lower()}. Could you confirm the latest status and expected date?"
                "\n\nThank you,\nProcurement")
    return {"id": key, "to": CONTACTS[team][1] + "@acb.example", "subject": subject,
            "body": body, "status": "pending"}
