from alembic import context
from sqlalchemy import create_engine
from factory.settings import database_url

with create_engine(database_url()).begin() as conn:
    conn.exec_driver_sql("SET LOCAL ROLE af_owner")
    conn.exec_driver_sql("SELECT pg_advisory_xact_lock(791731)")
    context.configure(connection=conn)
    with context.begin_transaction():
        context.run_migrations()
    conn.exec_driver_sql("GRANT SELECT ON alembic_version TO af_api,af_worker")
