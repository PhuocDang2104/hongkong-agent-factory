from factory.domain.workflow import WorkflowVersion, template
from factory.domain.errors import require
from .start_run import deployment


class WorkflowService:
    def __init__(self, model):
        self.model = model

    def save(self, db, actor, data, id=None, etag=None):
        if id:
            flow = db.get("workflows", id, True)
            require(flow["creator"] == actor)
            require(
                data["base_version"] == flow["version"] and str(flow["version"]) == etag,
                "VERSION_CONFLICT",
                412,
            )
            old = db.find("workflow_versions", workflow_id=id, version=flow["version"])
            graph = data["graph"]
            wf = WorkflowVersion(graph, self.model)
            if graph["nodes"]:
                wf.validate(partial=True)
            if wf.fingerprint == old["digest"]:
                db.change("workflow_versions", old["id"], layout=data["layout"])
                return {"id": id, "version": flow["version"]}
            flow = db.change("workflows", id, version=flow["version"] + 1)
        else:
            graph = data.get("graph") or (
                template(data["template_id"]) if data.get("template_id") else {"nodes": [], "edges": []}
            )
            wf = WorkflowVersion(graph, self.model)
            if graph["nodes"]:
                wf.validate(partial=True)
            flow = db.add("workflows", creator=actor, name=data["name"])
        db.add(
            "workflow_versions",
            workflow_id=flow["id"],
            version=flow["version"],
            graph=graph,
            layout=data.get("layout", {}),
            digest=wf.fingerprint,
            status="Draft",
        )
        return {"id": flow["id"], "version": flow["version"]}

    def current(self, db, id):
        flow = db.get("workflows", id)
        v = db.find("workflow_versions", workflow_id=id, version=flow["version"])
        reports = db.rows("test_reports", version_id=v["id"])
        return {
            **v,
            "name": flow["name"],
            "report": reports[-1] if reports else None,
            "deployment": db.find("deployments", workflow_id=id, active=True),
        }

    def deploy(self, db, actor, id, data):
        flow = db.get("workflows", id, True)
        require(flow["creator"] == actor)
        v = db.find("workflow_versions", workflow_id=id, version=data["version"])
        require(v and v["digest"] == data["digest"], "VERSION_CONFLICT", 412)
        reports = db.rows("test_reports", version_id=v["id"])
        WorkflowVersion(v["graph"], self.model).publish(reports[-1] if reports else None)
        self.pause(db, actor, id)
        dep = db.add(
            "deployments", version_id=v["id"], workflow_id=id, report_id=reports[-1]["id"], actor=actor
        )
        db.change("workflow_versions", v["id"], status="Active")
        return {"deployment_id": dep["id"]}

    def pause(self, db, actor, id):
        require(db.get("workflows", id, True)["creator"] == actor)
        live = db.find("deployments", workflow_id=id, active=True)
        if live:
            deployment(db, live["id"], self.model)
            db.change("deployments", live["id"], active=False)
            db.change("workflow_versions", live["version_id"], status="Paused")
        return {"paused": True}
