from alembic import op
from migrations.tables import scoped

revision = "0001_identity"
down_revision = None


def upgrade():
    op.execute("CREATE TABLE tenants(id text, team_id text, PRIMARY KEY(id,team_id))")
    op.execute(
        "INSERT INTO tenants VALUES ('harbour','trade_ops'),('harbour','other'),('island','trade_ops')"
    )
    scoped("users", "name text NOT NULL, preferences jsonb NOT NULL DEFAULT '{}'::jsonb")
    scoped(
        "memberships",
        "actor text NOT NULL, role text NOT NULL, active boolean NOT NULL DEFAULT true",
        "actor:users",
        ", UNIQUE(tenant_id,actor)",
    )
    scoped(
        "grants",
        """principal text NOT NULL, action text NOT NULL, resource text NOT NULL,
        purpose text NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz""",
        "principal:users",
    )
    scoped(
        "sessions",
        "actor text NOT NULL, expires_at timestamptz NOT NULL, csrf text NOT NULL",
        "actor:users",
    )
