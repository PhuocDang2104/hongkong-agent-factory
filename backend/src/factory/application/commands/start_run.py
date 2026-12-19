from factory.domain.workflow import WorkflowVersion
from factory.domain.runs import Run
from factory.domain.errors import require
from factory.domain.events import Event
from ..services.access import access


def deployment(db, id, model):
    db.lock("deployment:" + id)
    dep = db.get("deployments", id)
    require(dep["active"], "PAUSED", 409)
    version = db.get("workflow_versions", dep["version_id"])
    workflow = WorkflowVersion(version["graph"], model)
    workflow.publish(db.get("test_reports", dep["report_id"]))
    return dep, workflow


class StartRun:
    def __init__(self, source, clock, model):
        self.source, self.clock, self.model = source, clock, model

    def execute(self, db, actor, deployment_id, dataset_id, scheduled_at=None):
        dep, wf = deployment(db, deployment_id, self.model)
        access(db, dep["actor"], "build", self.clock.now(), True)
        access(db, actor, "build", self.clock.now(), True)
        require(wf.validate()["source"]["dataset"] == dataset_id, "DATASET_MISMATCH", 422)
        run = db.add(
            "runs",
            ignore=True,
            created_at=self.clock.now(),
            deployment_id=deployment_id,
            creator=actor,
            business_date_hk=Run(deployment_id, self.clock.now()).business_date,
            scheduled_at=scheduled_at,
        )
        if not run:
            return None
        for ref in self.source.list_due(db, dataset_id):
            case = self.source.load(db, ref)
            cr = db.add(
                "case_runs",
                run_id=run["id"],
                case_id=ref,
                case_version=case.version,
                state="RECEIVED",
                desk_id="desk.cam",
            )
            db.event(run["id"], Event.RECEIVED, ref, version=case.version, to_desk="desk.cam")
            enqueue(db, actor, cr)
        return {"run_id": run["id"]}


def enqueue(db, actor, cr):
    db.add(
        "jobs",
        ignore=True,
        actor=actor,
        step_key=f"{cr['run_id']}/{cr['case_id']}/verify/{cr['case_version']}",
        payload={"type": "case", "cr": cr["id"]},
    )
