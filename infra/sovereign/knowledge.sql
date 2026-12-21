-- Additive schema, run as the migration owner after the two service roles exist.
CREATE EXTENSION IF NOT EXISTS vector;

-- Scopes are JSON arrays, so separators in an identity cannot alias another scope.
CREATE OR REPLACE FUNCTION kg_scope() RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN nullif(current_setting('af.tenant', true), '') IS NOT NULL
                 AND nullif(current_setting('af.team', true), '') IS NOT NULL
                 AND nullif(current_setting('af.user_id', true), '') IS NOT NULL
                 AND nullif(current_setting('af.role', true), '') IS NOT NULL
           THEN jsonb_build_array(current_setting('af.tenant'),current_setting('af.team'),
                                  current_setting('af.user_id'),current_setting('af.role'))::text END
$$;

CREATE TABLE IF NOT EXISTS kg_node (
    scope text NOT NULL DEFAULT kg_scope(),
    id text NOT NULL,
    kind text NOT NULL,
    label text NOT NULL,
    version text NOT NULL,
    description text NOT NULL DEFAULT '',
    required text[] NOT NULL DEFAULT '{}',
    retired boolean NOT NULL DEFAULT false,
    valid_until timestamptz,
    PRIMARY KEY(scope,id)
);
CREATE INDEX IF NOT EXISTS kg_lookup ON kg_node(scope,kind,label);

CREATE TABLE IF NOT EXISTS kg_edge (
    scope text NOT NULL DEFAULT kg_scope(),
    src text NOT NULL,
    rel text NOT NULL,
    dst text NOT NULL,
    PRIMARY KEY(scope,src,rel,dst),
    FOREIGN KEY(scope,src) REFERENCES kg_node(scope,id),
    FOREIGN KEY(scope,dst) REFERENCES kg_node(scope,id)
);
CREATE INDEX IF NOT EXISTS kg_reverse ON kg_edge(scope,dst,rel,src);
CREATE UNIQUE INDEX IF NOT EXISTS kg_one_release ON kg_edge(scope,src) WHERE rel='ACTIVE_RELEASE';

-- Revocation is an authoritative, unit-wide deny even for new users and stale projections.
CREATE TABLE IF NOT EXISTS kg_deny (
    tenant_id text NOT NULL DEFAULT current_setting('af.tenant'),
    team_id text NOT NULL DEFAULT current_setting('af.team'),
    tool text NOT NULL,
    revoked_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id,team_id,tool)
);
ALTER TABLE kg_deny ENABLE ROW LEVEL SECURITY;
ALTER TABLE kg_deny FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kg_unit ON kg_deny;
CREATE POLICY kg_unit ON kg_deny USING (tenant_id=current_setting('af.tenant',true)
    AND team_id=current_setting('af.team',true));

-- Only masked text is accepted. Direct-view sources have no chunks, object or index.
CREATE TABLE IF NOT EXISTS kg_document (
    scope text NOT NULL DEFAULT kg_scope(),
    id text NOT NULL,
    layer text NOT NULL CHECK(layer IN ('enterprise','business','operational','factory','memory')),
    source text NOT NULL,
    record_key text NOT NULL,
    location text NOT NULL,
    observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    fixture_valid_until timestamptz,
    reference_only boolean NOT NULL,
    digest text,
    sensitivity text NOT NULL DEFAULT 'masked',
    retain_until timestamptz NOT NULL DEFAULT now() + interval '90 days',
    artifact_id uuid,
    object_key text,
    object_version text,
    PRIMARY KEY(scope,id),
    FOREIGN KEY(scope,id) REFERENCES kg_node(scope,id),
    UNIQUE(scope,artifact_id),
    CHECK (NOT reference_only OR (digest IS NULL AND artifact_id IS NULL)),
    CHECK ((object_key IS NULL) = (object_version IS NULL))
);
ALTER TABLE kg_document ADD COLUMN IF NOT EXISTS fixture_valid_until timestamptz;
CREATE TABLE IF NOT EXISTS kg_chunk (
    scope text NOT NULL DEFAULT kg_scope(),
    id text NOT NULL,
    part int NOT NULL,
    masked_text text NOT NULL,
    model text NOT NULL,
    words tsvector,
    embedding vector(256),
    PRIMARY KEY(scope,id,part,model),
    FOREIGN KEY(scope,id) REFERENCES kg_node(scope,id)
);
CREATE INDEX IF NOT EXISTS kg_words ON kg_chunk USING gin(words);
CREATE INDEX IF NOT EXISTS kg_embedding ON kg_chunk USING hnsw (embedding vector_cosine_ops);

-- Coalesce mutations into a single snapshot invalidation per principal. A transaction
-- that publishes a graph has to own this row until the Neo4j commit is acknowledged.
CREATE TABLE IF NOT EXISTS kg_outbox (
    scope text PRIMARY KEY DEFAULT kg_scope(),
    revision uuid NOT NULL DEFAULT gen_random_uuid(),
    queued_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS kg_projection (
    scope text PRIMARY KEY DEFAULT kg_scope(),
    revision uuid NOT NULL,
    synced_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE OR REPLACE FUNCTION kg_dirty() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO kg_outbox DEFAULT VALUES
    ON CONFLICT (scope) DO UPDATE SET revision=excluded.revision;
    RETURN NULL;
END $$;

DO $$
DECLARE obj text;
BEGIN
    FOREACH obj IN ARRAY ARRAY['kg_node','kg_edge','kg_document','kg_chunk','kg_outbox','kg_projection'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',obj);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',obj);
        EXECUTE format('DROP POLICY IF EXISTS kg_policy ON %I',obj);
        EXECUTE format('CREATE POLICY kg_policy ON %I USING (scope=kg_scope()) WITH CHECK (scope=kg_scope())',obj);
    END LOOP;
    FOREACH obj IN ARRAY ARRAY['kg_node','kg_edge'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS kg_changed ON %I',obj);
        EXECUTE format('CREATE TRIGGER kg_changed AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION kg_dirty()',obj);
    END LOOP;
END $$;

GRANT SELECT ON kg_deny,kg_node,kg_edge,kg_document,kg_chunk,kg_projection,kg_outbox TO atoms_app,atoms_index;
GRANT INSERT ON kg_deny,kg_node,kg_edge,kg_document,kg_chunk TO atoms_app;
GRANT UPDATE ON kg_node TO atoms_app,atoms_index;
GRANT DELETE ON kg_edge TO atoms_app;
GRANT INSERT,UPDATE,DELETE ON kg_outbox TO atoms_app,atoms_index;
GRANT INSERT,UPDATE ON kg_projection TO atoms_app,atoms_index;
GRANT DELETE,UPDATE ON kg_chunk TO atoms_app,atoms_index;
GRANT UPDATE ON kg_document TO atoms_app,atoms_index;
