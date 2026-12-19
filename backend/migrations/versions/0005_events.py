from alembic import op
from migrations.tables import scoped

revision = "0005_events"
down_revision = "0004_outputs"


def upgrade():
    scoped(
        "run_events",
        "run_id text NOT NULL, seq int NOT NULL, kind text NOT NULL, data jsonb NOT NULL",
        "run_id:runs",
        ", UNIQUE(run_id,seq)",
    )
    scoped(
        "audit_log",
        "actor text NOT NULL, action text NOT NULL, policy_version text NOT NULL, trace_id text NOT NULL, reason text NOT NULL",
    )
    scoped(
        "command_results",
        """actor text NOT NULL, route text NOT NULL, key text NOT NULL, digest text NOT NULL,
        result jsonb NOT NULL, code int NOT NULL""",
        "actor:users",
        ", UNIQUE(tenant_id,actor,route,key)",
    )
    op.execute("GRANT SELECT ON test_inbox TO af_api, af_worker")
    op.execute(
        "GRANT INSERT,UPDATE ON sessions,agents,offers,workflows,workflow_versions,deployments TO af_api"
    )
    op.execute("GRANT INSERT ON grants,command_results,effects TO af_api")
    op.execute("GRANT UPDATE(preferences) ON users TO af_api")
    op.execute("GRANT UPDATE(revoked_at) ON grants TO af_api")
    op.execute("GRANT INSERT,UPDATE ON runs,case_runs,approvals,jobs TO af_api,af_worker")
    op.execute("GRANT INSERT ON drafts,artifacts,tasks,audit_log,run_events TO af_api,af_worker")
    op.execute("GRANT INSERT,UPDATE ON heartbeat,cases,documents TO af_worker")
    op.execute("GRANT INSERT ON test_reports TO af_worker")
    op.execute("GRANT UPDATE(status) ON workflow_versions TO af_worker")
