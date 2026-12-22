"""Additional synthetic registers for ATM operations and compliance monitoring."""
from datetime import timedelta

from .acb import AS_OF, PROFILE, records

ATM = [
    ("TM-13", "Cân quỹ ATM", "ATM cash proof", "Cash Operations", "kiểm quỹ, cash proof, tồn cuối",
     "So tồn đầu cộng tiếp quỹ trừ tiền đã chi với kiểm đếm. Chuyển kiểm soát viên khi thiếu số đếm hoặc lệch từ một đồng.",
     "Compare opening cash plus loads less cash dispensed with the physical count. Escalate missing counts and any difference."),
    ("GD-14", "Nhật ký giao dịch ATM", "ATM journal matching", "Card Operations", "switch, nhật ký điện tử, ledger",
     "Theo mã giao dịch, đối chiếu tiền máy chi, chuyển mạch và ghi nợ ròng sau hoàn. Thiếu log, ghi sổ lặp hoặc lệch tiền phải rà soát.",
     "Match dispensed, switch and net ledger amounts by reference. Review missing logs, duplicate postings and mismatches."),
    ("TS-15", "Tra soát rút tiền", "Withdrawal disputes", "Card Services", "tra soát ATM, dispute, biên nhận",
     "Ưu tiên phiếu mở quá hai ngày làm việc, thiếu chứng từ hoặc có giao dịch bất thường. Đếm từ ngày kế tiếp, bỏ thứ Bảy và Chủ nhật trong kỳ. Không tự hoàn tiền.",
     "Escalate open tickets after two business days, with missing evidence or journal exceptions. Count weekdays after intake. No automatic refund."),
    ("TQ-16", "Dự báo tiếp quỹ", "Cash coverage forecast", "Cash Planning", "cash runway, tiếp quỹ, dự báo",
     "Dùng ba ngày liên tục đã cân quỹ để ước lượng nhu cầu hai ngày tới. Nếu quỹ không khớp thì tách ra xác minh. Chỉ đề xuất rà soát.",
     "Estimate two days of demand from three consecutive reconciled days. Separate unverified counts for review. Do not order cash."),
]
COMPLIANCE = [
    ("KN-17", "Theo dõi kiến nghị", "Remediation deadlines", "Compliance", "kiến nghị, khắc phục, overdue",
     "Lọc kiến nghị chưa đóng và quá hạn theo ngày chốt. Ưu tiên mức cao rồi số ngày quá hạn. Đến hạn hôm nay chưa tính là quá hạn.",
     "List open actions past their due date. Sort high severity first then oldest overdue. Due today is not late."),
    ("BC-18", "Xác minh bằng chứng", "Closure evidence", "Internal Control", "bằng chứng, closure proof, độc lập",
     "Hồ sơ đã trình hoặc đóng phải có bằng chứng đúng phiên bản, còn hiệu lực và người kiểm tra khác người xử lý. Chuyển người giám sát nếu thiếu.",
     "Submitted and closed actions require current evidence at the matching revision and an independent reviewer. Escalate exceptions."),
    ("PQ-19", "Rà soát quyền tác nghiệp", "Entitlement review", "Access Control", "xung đột quyền, maker checker, SoD",
     "Bỏ quyền đã thu hồi. Kiểm tra quyền hết hạn, sai đơn vị và quyền lập kiêm duyệt của cùng nhân sự trên cùng hệ thống. Không thay đổi quyền.",
     "Ignore revoked grants. Check expiry, unit mismatch and simultaneous maker and checker access on the same system. Never change access."),
    ("TL-20", "Phát hiện lỗi tái diễn", "Recurring findings", "Compliance", "tái diễn, repeat findings, kỳ kiểm tra",
     "Gom theo đơn vị và chốt kiểm soát. Cảnh báo nếu phát hiện trong ít nhất hai kỳ riêng biệt và còn kiến nghị mở. Không đếm lặp trong một kỳ.",
     "Group by business unit and control. Flag at least two distinct review cycles with an open finding. Deduplicate within a cycle."),
]


def day(offset):
    return (AS_OF + timedelta(days=offset)).isoformat()


def desk(code, name, team, role, rules):
    return {
        "profile": [PROFILE | dict(code=code, name=name, unit=code.split("-")[0], team=team, role=role)],
        "policies": [dict(code=c, title=t, en=e, owner=o, terms=k, rule=r, english=a, version=1,
                          department=role, team=team)
                     for c, t, e, o, k, r, a in rules],
    }


def atm_records():
    data = desk("ATM-021", "Nguyễn Ngọc Linh", "Vận hành ATM", "ATM Operations", ATM)
    data.update(terminals=[], balances=[], journals=[], disputes=[])
    for i in range(1, 13):
        machine = f"TMN-{i:02}"
        data["terminals"].append(dict(code=machine, zone=("SG", "HN", "DN")[(i-1) % 3],
                                      owner=f"OPS-{1 + (i-1)//4}", policy="TQ-16"))
        cash = (25 + 4*i) * 1_000_000
        for d in range(3):
            load = 20_000_000 if i % 4 == 0 and d == 1 else 0
            paid = (5 + d + i % 4) * 1_000_000
            close = cash + load - paid
            delta = {(3, 2): -500_000, (6, 1): 1, (10, 0): 200_000}.get((i, d), 0)
            data["balances"].append(dict(code=f"CASH-{i:02}-{d+1}", terminal=machine, date=day(d-2),
                                         opening=cash, load=load, dispensed=paid,
                                         counted=None if (i, d) == (8, 2) else close + delta, policy="TM-13"))
            cash = close
        # A sample of journal entries, separate from the full daily cash totals.
        for j in range(10):
            n = (i-1)*10+j+1
            amount = (1 + n % 8) * 200_000
            item = dict(code=f"TX-{n:03}", terminal=machine, date=day(-n % 7 - 7),
                        journal=amount, switch=amount, debit=amount, reversed=0, postings=1, policy="GD-14")
            if n in (3, 26, 47):
                item.update(journal=0)
            elif n in (5, 31, 84):
                item.update(journal=None)
            elif n in (8, 55):
                item.update(postings=2, debit=amount*2)
            elif n in (10, 12, 41, 70):
                item.update(journal=0, switch=0, reversed=amount)
            elif n in (11, 98):
                item.update(switch=amount-1)
            data["journals"].append(item)
    for i, n in enumerate((3, 5, 8, 10, 11, 12, 26, 29, 31, 41, 44, 55), 1):
        data["disputes"].append(dict(code=f"TSO-{i:02}", transaction=f"TX-{n:03}", opened=day(-5 + (i-1) % 6),
                                     state="closed" if i in (2, 7) else "open", evidence=i not in (3, 6),
                                     owner=f"CARD-{1+i%3}", policy="TS-15"))
    return data


def compliance_records():
    data = desk("CMP-008", "Lê Thanh Vy", "Giám sát tuân thủ", "Compliance Monitoring", COMPLIANCE)
    data.update(findings=[], actions=[], proofs=[], grants=[])
    for n in range(1, 25):
        unit = ("OPS", "CARD", "IT", "FIN")[(n-1) % 4]
        control = ("SOD", "LOG", "KYS")[(n-1)//4 % 3]
        cycle = "2026-Q3" if n <= 12 or n == 13 else "2026-Q4"
        finding, action = f"FND-{n:02}", f"ACT-{n:02}"
        status = ("open", "submitted", "closed", "closed", "open", "submitted")[(n-1) % 6]
        owner = f"{unit}-{n:02}"
        data["findings"].append(dict(code=finding, unit=unit, control=control, cycle=cycle,
                                     severity="high" if n % 3 == 1 else "medium", policy="TL-20"))
        data["actions"].append(dict(code=action, finding=finding, owner=owner, due=day((n-1) % 7 - 3),
                                    state=status, revision=2, policy="KN-17"))
        if n not in (2, 8, 11, 21):
            data["proofs"].append(dict(code=f"EVD-{n:02}", action=action, revision=1 if n in (4, 14) else 2,
                                       reviewer=owner if n in (3, 16) else f"CTL-{n:02}",
                                       validTo=day(-1 if n in (6, 20) else 0 if n == 9 else 35), policy="BC-18"))
    for i in range(1, 17):
        unit = "CARD" if i % 2 else "OPS"
        for j in range(2):
            data["grants"].append(dict(code=f"GRT-{i:02}-{j+1}", holder=f"EMP-{i:02}", unit=unit,
                                       scope="IT" if i in (6, 13) and j else unit,
                                       system="Payments" if not j or i in (1, 4, 5, 12) else "Cards",
                                       duty="maker" if not j else "checker", revoked=i in (4, 8) and bool(j),
                                       validTo=day(-1 if i in (5, 8, 11) and j else 0 if i == 9 else 20),
                                       policy="PQ-19"))
    return data


LIBRARIES = {"procurement": records, "atm": atm_records, "compliance": compliance_records}


def public_records():
    return {f"{role}_{kind}": rows for role, create in LIBRARIES.items() for kind, rows in create().items()}


def projection(bank):
    if not bank.get("profile"):
        raise ValueError("Missing edition")
    return {**dict.fromkeys(("requests", "vendors", "quotes", "orders", "services", "incidents",
                             "batches", "feeds"), []), **bank}
