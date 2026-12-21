DO $$
DECLARE r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['atoms_app','atoms_index','atoms_scheduler','atoms_delivery'] LOOP
        IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname=r) THEN
            EXECUTE format('CREATE ROLE %I LOGIN NOBYPASSRLS', r);
        END IF;
        EXECUTE format('ALTER ROLE %I PASSWORD %L', r, trim(pg_read_file('/run/secrets/'||r)));
        EXECUTE format('ALTER ROLE %I SET search_path TO checkpoints,public', r);
        EXECUTE format('GRANT CONNECT ON DATABASE studio TO %I',r);
        EXECUTE format('GRANT USAGE ON SCHEMA public TO %I',r);
    END LOOP;
END $$;
CREATE SCHEMA IF NOT EXISTS checkpoints;
REVOKE ALL ON SCHEMA checkpoints FROM PUBLIC;
GRANT USAGE ON SCHEMA checkpoints TO atoms_app,atoms_scheduler;
