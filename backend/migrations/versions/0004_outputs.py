from alembic import op
from migrations.tables import scoped

revision = "0004_outputs"
down_revision = "0003_execution"


def upgrade():
    scoped(
        "artifacts",
        """case_run_id text NOT NULL, agent_id text NOT NULL, kind text NOT NULL, content bytea NOT NULL,
        digest text NOT NULL, case_version int NOT NULL, provenance jsonb NOT NULL""",
        "case_run_id:case_runs agent_id:agents",
    )
    scoped(
        "drafts",
        """case_run_id text NOT NULL, creator text NOT NULL, case_version int NOT NULL,
        body text NOT NULL, draft_hash text NOT NULL""",
        "case_run_id:case_runs creator:users",
    )
    scoped(
        "approvals",
        """draft_id text NOT NULL, case_run_id text NOT NULL, case_version int NOT NULL, draft_hash text NOT NULL,
        expires_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'OPEN', decided_by text, reason text""",
        "draft_id:drafts case_run_id:case_runs decided_by:users",
    )
    scoped(
        "effects",
        """case_id text NOT NULL, action text NOT NULL, business_date_hk date NOT NULL,
        approval_id text NOT NULL, body text NOT NULL, actor text NOT NULL""",
        "case_id:cases approval_id:approvals actor:users",
        ", UNIQUE(tenant_id,case_id,action,business_date_hk)",
    )
    scoped(
        "tasks",
        "case_id text NOT NULL, task_kind text NOT NULL, case_version int NOT NULL",
        "case_id:cases",
        ", UNIQUE(tenant_id,case_id,task_kind,case_version)",
    )
    op.execute(
        "CREATE VIEW test_inbox WITH (security_invoker=true) AS SELECT * FROM effects WHERE action='reminder'"
    )
