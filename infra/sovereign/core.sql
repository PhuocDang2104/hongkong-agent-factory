-- Apply in a transaction after knowledge.sql and PostgresSaver.setup().
CREATE TABLE IF NOT EXISTS af_record (
  scope text NOT NULL DEFAULT kg_scope(),
  kind text NOT NULL, id text NOT NULL, payload jsonb NOT NULL,
  touched timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(scope,kind,id),
  CHECK(jsonb_typeof(payload)='object' AND payload ? 'id' AND payload->>'id'=id)
);
CREATE INDEX IF NOT EXISTS af_recent ON af_record(scope,kind,touched DESC);
CREATE TABLE IF NOT EXISTS af_event (
  scope text NOT NULL DEFAULT kg_scope(), id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_id text NOT NULL, role text NOT NULL, status text NOT NULL, artifact text NOT NULL,
  at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS af_activity ON af_event(scope,job_id,id);
CREATE OR REPLACE FUNCTION af_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.kind IN ('release','run','receipt','request','skill','audit')
       OR (OLD.kind,OLD.id,OLD.scope) IS DISTINCT FROM (NEW.kind,NEW.id,NEW.scope) THEN
        RAISE EXCEPTION 'Immutable record';
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS af_immutable ON af_record;
CREATE TRIGGER af_immutable BEFORE UPDATE ON af_record FOR EACH ROW EXECUTE FUNCTION af_guard();
ALTER TABLE af_record ENABLE ROW LEVEL SECURITY;
ALTER TABLE af_record FORCE ROW LEVEL SECURITY;
ALTER TABLE af_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE af_event FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS af_actor ON af_record;
DROP POLICY IF EXISTS af_events ON af_event;
CREATE POLICY af_actor ON af_record USING (scope=kg_scope()) WITH CHECK (scope=kg_scope());
CREATE POLICY af_events ON af_event USING (scope=kg_scope()) WITH CHECK (scope=kg_scope());
GRANT SELECT,INSERT,UPDATE ON af_record TO atoms_app;
GRANT SELECT,INSERT ON af_event TO atoms_app,atoms_scheduler;
GRANT SELECT,INSERT,UPDATE ON af_record TO atoms_scheduler,atoms_delivery;
REVOKE ALL ON checkpoints.checkpoint_migrations FROM atoms_app,atoms_scheduler;
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['checkpoints','checkpoint_writes','checkpoint_blobs'] LOOP
        EXECUTE format('ALTER TABLE checkpoints.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE checkpoints.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS af_threads ON checkpoints.%I', t);
        EXECUTE format($policy$
          CREATE POLICY af_threads ON checkpoints.%I USING (
              starts_with(thread_id,nullif(current_setting('af.thread_prefix',true),''))
          ) WITH CHECK (starts_with(thread_id,nullif(current_setting('af.thread_prefix',true),'')))
        $policy$, t);
        EXECUTE format('GRANT SELECT,INSERT,UPDATE ON checkpoints.%I TO atoms_app,atoms_scheduler', t);
    END LOOP;
END $$;
GRANT SELECT ON kg_deny,kg_node,kg_edge,kg_projection,kg_outbox TO atoms_scheduler,atoms_delivery;
GRANT SELECT ON kg_chunk,kg_document TO atoms_scheduler;
GRANT INSERT,UPDATE ON kg_node,kg_outbox TO atoms_scheduler;
GRANT INSERT ON kg_edge,kg_document,kg_chunk TO atoms_scheduler;
GRANT DELETE ON kg_edge TO atoms_scheduler;
DROP POLICY IF EXISTS af_worker_read ON af_record;
DROP POLICY IF EXISTS af_worker_insert ON af_record;
DROP POLICY IF EXISTS af_worker_update ON af_record;
CREATE POLICY af_worker_read ON af_record AS RESTRICTIVE FOR SELECT TO atoms_delivery
  USING (kind IN ('approval','outbox','receipt','desk','release','run','source','grant'));
CREATE POLICY af_worker_insert ON af_record AS RESTRICTIVE FOR INSERT TO atoms_delivery
  WITH CHECK (kind IN ('receipt','audit'));
CREATE POLICY af_worker_update ON af_record AS RESTRICTIVE FOR UPDATE TO atoms_delivery
  USING (kind IN ('outbox','approval'));
DROP POLICY IF EXISTS af_schedule_insert ON af_record;
DROP POLICY IF EXISTS af_schedule_update ON af_record;
CREATE POLICY af_schedule_insert ON af_record AS RESTRICTIVE FOR INSERT TO atoms_scheduler
  WITH CHECK (kind IN ('approval','run','request','audit','source','baseline','slot'));
CREATE POLICY af_schedule_update ON af_record AS RESTRICTIVE FOR UPDATE TO atoms_scheduler
  USING (kind IN ('source','baseline','slot'));
DO $$ BEGIN
    IF EXISTS(SELECT FROM af_record WHERE scope='' OR length(id)=0)
       OR NOT EXISTS(SELECT FROM pg_extension WHERE extname='vector')
       OR (SELECT count(*) FROM agents)<>10 THEN RAISE EXCEPTION 'Integrity check failed'; END IF;
END $$;
