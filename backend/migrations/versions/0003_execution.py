from alembic import op
from migrations.tables import scoped

revision = "0003_execution"
down_revision = "0002_definitions"


def upgrade():
    scoped(
        "deployments",
        """version_id text NOT NULL, workflow_id text NOT NULL, report_id text NOT NULL,
        actor text NOT NULL, active boolean NOT NULL DEFAULT true""",
        "report_id:test_reports version_id:workflow_versions workflow_id:workflows actor:users",
    )
    op.execute("CREATE UNIQUE INDEX one_live ON deployments(tenant_id,workflow_id) WHERE active")
    scoped(
        "cases",
        """alias text NOT NULL, dataset text NOT NULL, version int NOT NULL,
        contact boolean NOT NULL, invoice_id text, days int NOT NULL DEFAULT 0""",
    )
    scoped(
        "documents",
        """case_id text NOT NULL, kind text NOT NULL, content bytea NOT NULL, digest text NOT NULL""",
        "case_id:cases",
        ", UNIQUE(tenant_id,case_id,kind)",
    )
    scoped(
        "runs",
        """deployment_id text NOT NULL, business_date_hk date NOT NULL, scheduled_at timestamptz,
        creator text NOT NULL, last_seq int NOT NULL DEFAULT 0""",
        "deployment_id:deployments creator:users",
        ", UNIQUE(id), UNIQUE(deployment_id,scheduled_at)",
    )
    scoped(
        "case_runs",
        """run_id text NOT NULL, case_id text NOT NULL, case_version int NOT NULL,
        state text NOT NULL, desk_id text NOT NULL, reason text, approval_id text, receipt_id text, checklist_id text,
        brief_id text, updated_at timestamptz NOT NULL DEFAULT now()""",
        "run_id:runs case_id:cases",
        ", UNIQUE(run_id,case_id)",
    )
    scoped(
        "jobs",
        """step_key text NOT NULL, status text NOT NULL DEFAULT 'READY', actor text NOT NULL, payload jsonb NOT NULL,
        result jsonb, available_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, lease_token text,
        attempt int NOT NULL DEFAULT 0""",
        "actor:users",
        ", UNIQUE(tenant_id,step_key)",
    )
    op.execute("CREATE INDEX ix_poll ON jobs(available_at,id) WHERE status='READY'")
    scoped("heartbeat", "seen_at timestamptz NOT NULL DEFAULT now()")
