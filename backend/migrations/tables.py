from alembic import op


def scoped(name, cols, refs="", unique=""):
    links = ""
    for link in refs.split():
        field, target = link.split(":")
        links += f", FOREIGN KEY(tenant_id,team_id,{field}) REFERENCES {target}(tenant_id,team_id,id)"
    op.execute(f"""CREATE TABLE {name} (
        tenant_id text NOT NULL DEFAULT current_setting('af.tenant'),
        team_id text NOT NULL DEFAULT current_setting('af.team'),
        id text NOT NULL DEFAULT gen_random_uuid()::text,
        created_at timestamptz NOT NULL DEFAULT now(),
        {cols}, PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,team_id,id),
        FOREIGN KEY(tenant_id,team_id) REFERENCES tenants(id,team_id)
        {links} {unique})""")
    op.execute(f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY")
    op.execute(f"ALTER TABLE {name} FORCE ROW LEVEL SECURITY")
    guard = "tenant_id = current_setting('af.tenant',true) AND team_id = current_setting('af.team',true)"
    op.execute(f"CREATE POLICY partition ON {name} USING ({guard}) WITH CHECK ({guard})")
    op.execute(f"GRANT SELECT ON {name} TO af_api,af_worker")
