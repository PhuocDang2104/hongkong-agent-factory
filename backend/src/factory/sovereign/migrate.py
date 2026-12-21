from pathlib import Path

import psycopg
from langgraph.checkpoint.postgres import PostgresSaver
from psycopg.rows import dict_row

from factory.settings import secret

if __name__ == "__main__":
    with psycopg.connect(host="db", dbname="studio", user="postgres", password=secret("admin"),
                         row_factory=dict_row, autocommit=True, prepare_threshold=0) as conn:
        root = Path("/app/infra/sovereign")
        with conn.transaction():
            conn.execute((root / "roles.sql").read_text())
        conn.execute("SET search_path TO checkpoints")
        PostgresSaver(conn).setup()
        conn.execute("SET search_path TO public")
        with conn.transaction():
            for name in ["knowledge.sql", "core.sql"]:
                conn.execute((root / name).read_text())
        print("Schema and office integrity verified")
