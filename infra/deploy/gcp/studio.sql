\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(178094);
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'studio_editor') THEN
    CREATE ROLE studio_editor LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;
ALTER ROLE studio_editor PASSWORD :'editor';
ALTER ROLE studio_editor SET statement_timeout = '4s';
GRANT CONNECT ON DATABASE studio TO studio_editor;
CREATE SCHEMA IF NOT EXISTS shared;
GRANT USAGE ON SCHEMA shared TO studio_editor;

CREATE TABLE IF NOT EXISTS shared.workspace (
  account text PRIMARY KEY,
  version bigint NOT NULL DEFAULT 0,
  expires_at timestamptz
);
CREATE TABLE IF NOT EXISTS shared.login (
  fingerprint text PRIMARY KEY,
  account text NOT NULL REFERENCES shared.workspace ON DELETE CASCADE,
  username text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS login_expiry ON shared.login (expires_at);
-- Shared training corpus only. QA sessions see the same synthetic recordings as their demo persona.
CREATE TABLE IF NOT EXISTS shared.training_call (
  owner text NOT NULL,
  reference text NOT NULL,
  topic text NOT NULL,
  transcript text NOT NULL,
  audio bytea,
  PRIMARY KEY (owner, reference)
);
INSERT INTO shared.training_call (owner,reference,topic,transcript)
SELECT 'an.tm@acb.example', reference, topic, transcript FROM (VALUES
 ('SR-118','Network cutover','The test failed. I understand the impact. I will confirm a new slot by 10 AM. Is that correct?'),
 ('SR-119','Card readers','The delivery was fast. Thank you for confirming. I will share the receipt by noon. Does that work?'),
 ('SR-120','ATM repair','The field team is slow. Please wait for a response.'),
 ('SR-121','Access renewal','The key will expire soon. I will contact support. Is that correct?'),
 ('SR-122','Backup link','The link failed again. I understand your concern. We will investigate.'),
 ('SR-123','Storage delivery','Great, the drives arrived. Thank you. I will verify the quantity by 4 PM.'),
 ('SR-124','Portal access','The upload failed. I am sorry for the delay. I will open a ticket by 2 PM. Does that work?'),
 ('SR-125','Invoice correction','The invoice is incorrect. I will request an amendment by noon.')
) AS c(reference,topic,transcript)
ON CONFLICT (owner,reference) DO NOTHING;
GRANT SELECT ON shared.training_call TO studio_editor;
ALTER TABLE shared.training_call ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS call_owner ON shared.training_call;
CREATE POLICY call_owner ON shared.training_call FOR SELECT TO studio_editor
  USING (owner=regexp_replace(current_setting('atoms.account',true), '^qa:[0-9a-f-]{36}:', ''));
CREATE TABLE IF NOT EXISTS shared.item (
  account text NOT NULL REFERENCES shared.workspace ON DELETE CASCADE,
  key text NOT NULL,
  body jsonb NOT NULL,
  version bigint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account, key)
);
CREATE TABLE IF NOT EXISTS shared.mutation (
  account text NOT NULL REFERENCES shared.workspace ON DELETE CASCADE,
  id uuid NOT NULL,
  fingerprint text NOT NULL,
  version bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account, id)
);
CREATE TABLE IF NOT EXISTS shared.run (
  account text NOT NULL REFERENCES shared.workspace ON DELETE CASCADE,
  desk text NOT NULL,
  id bigint GENERATED ALWAYS AS IDENTITY,
  mutation uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  body jsonb NOT NULL,
  PRIMARY KEY (account, desk, id)
);
CREATE TABLE IF NOT EXISTS shared.supplier_outbox (
  account text NOT NULL REFERENCES shared.workspace ON DELETE CASCADE,
  run_id uuid NOT NULL,
  draft_id text NOT NULL,
  body jsonb NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account, run_id, draft_id)
);
GRANT SELECT, INSERT ON shared.supplier_outbox TO studio_editor;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.workspace TO studio_editor;
GRANT SELECT, INSERT, DELETE ON shared.login, shared.mutation, shared.run TO studio_editor;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.item TO studio_editor;

DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['item','run','mutation','supplier_outbox'] LOOP
    EXECUTE format('ALTER TABLE shared.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('DROP POLICY IF EXISTS account_scope ON shared.%I', name);
    EXECUTE format('CREATE POLICY account_scope ON shared.%I TO studio_editor
      USING (account=current_setting(''atoms.account'',true))
      WITH CHECK (account=current_setting(''atoms.account'',true))', name);
  END LOOP;
END $$;
COMMIT;
