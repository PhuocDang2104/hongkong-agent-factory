import json
from dataclasses import asdict
from datetime import timedelta
from hashlib import sha256
from pathlib import Path
from io import BytesIO
from pypdf import PdfReader
from factory.bootstrap import Factory
from factory.domain.agents import TEAM
from factory.domain.errors import require
from factory.domain.workflow import template
from factory.application.commands.test_workflow import trial

root = Path("/fixtures")


def read_pdf(ds, ref, kind):
    content = (root / ds / "documents" / f"{ref}-{kind}.pdf").read_bytes()
    text = PdfReader(BytesIO(content)).pages[0].extract_text()
    require(ref in text and kind in text, "INVALID_PDF", 422)
    return content


def seed(f):
    require(f.config.qa)
    with f.uow() as db:
        db.conn.exec_driver_sql("SET LOCAL ROLE af_owner")
        for id, role in json.loads((root / "demo_users.json").read_text()).items():
            if db.add("users", id=id, name=id.replace("_", " ").title(), ignore=True):
                db.add("memberships", actor=id, role=role)
                for action in (
                    "read",
                    {"checker": "decide", "maker": "build", "data_owner": "grant", "importer": "import"}[
                        role
                    ],
                ):
                    db.add(
                        "grants",
                        principal=id,
                        action=action,
                        resource="team",
                        purpose="sandbox",
                        expires_at=f.clock.now() + timedelta(days=30),
                    )
        for key, (name, spec) in TEAM.items():
            db.add(
                "agents",
                id=key,
                ignore=True,
                name=name,
                creator="maker",
                desk_id="desk." + key,
                spec=asdict(spec),
            )
        for ds in ("trade_hk", "loans", "invoices"):
            for row in json.loads((root / ds / "cases.json").read_text()):
                kinds = row.pop("documents")
                db.add("cases", ignore=True, dataset=ds, **row)
                for kind in kinds:
                    content = read_pdf(ds, row["id"], kind)
                    db.add(
                        "documents",
                        ignore=True,
                        case_id=row["id"],
                        kind=kind,
                        content=content,
                        digest=sha256(content).hexdigest(),
                    )
        if not db.find("workflows", name="Import invoices"):
            id = f.flows.save(db, "maker", {"name": "Import invoices", "graph": template()})["id"]
            v = f.flows.current(db, id)
            report = trial(
                v["graph"],
                f.config.model,
                [f.source.load(db, r) for r in f.source.list_due(db, "trade_hk")],
                f.clock,
            )
            db.add(
                "test_reports",
                version_id=v["id"],
                digest=v["digest"],
                passed=report["passed"],
                report=report,
            )
            dep = f.flows.deploy(db, "maker", id, v)
            f.start.execute(db, "maker", dep["deployment_id"], "trade_hk")


if __name__ == "__main__":
    seed(Factory())
