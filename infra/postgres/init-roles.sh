#!/bin/sh
set -eu
for role in migrate api worker; do
  password=$(cat "/run/secrets/$role.pass")
  case "$password" in *[!a-f0-9]*|'') exit 1;; esac
  psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE af_$role LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '$password';
SQL
done
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE af_owner NOLOGIN;
GRANT af_owner TO af_migrate;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO af_owner;
SQL
