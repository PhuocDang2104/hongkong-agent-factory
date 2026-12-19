from migrations.tables import scoped

revision = "0002_definitions"
down_revision = "0001_identity"


def upgrade():
    scoped(
        "agents",
        "name text NOT NULL, desk_id text NOT NULL, creator text NOT NULL, spec jsonb NOT NULL, version int NOT NULL DEFAULT 1",
        "creator:users",
    )
    scoped(
        "offers",
        "agent_id text NOT NULL, creator text NOT NULL, scope text NOT NULL, status text NOT NULL, grant_id text",
        "creator:users agent_id:agents grant_id:grants",
    )
    scoped(
        "workflows",
        "name text NOT NULL, creator text NOT NULL, version int NOT NULL DEFAULT 1",
        "creator:users",
    )
    scoped(
        "workflow_versions",
        """workflow_id text NOT NULL, version int NOT NULL, graph jsonb NOT NULL,
        layout jsonb NOT NULL, digest text NOT NULL, status text NOT NULL""",
        "workflow_id:workflows",
        ", UNIQUE(tenant_id,workflow_id,version)",
    )
    scoped(
        "test_reports",
        "version_id text NOT NULL, digest text NOT NULL, report jsonb NOT NULL, passed boolean NOT NULL",
        "version_id:workflow_versions",
    )
