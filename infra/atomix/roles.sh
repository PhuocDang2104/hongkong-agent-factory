#!/bin/sh
set -eu
psql -X -v ON_ERROR_STOP=1 -U postgres -d studio <<'SQL'
CREATE ROLE studio_reader LOGIN;
DO $$
BEGIN
  EXECUTE format('ALTER ROLE studio_reader PASSWORD %L',trim(pg_read_file('/run/secrets/reader')));
END
$$;
SQL
