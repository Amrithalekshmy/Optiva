import os
from pathlib import Path
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

def make_pool():
    return ConnectionPool(
        os.environ["DATABASE_URL"], min_size=1, max_size=8, open=False,
        kwargs={"row_factory": dict_row, "options": "-c search_path=optiva,pg_catalog"},
    )

def migrate(pool):
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(41204721)")
        conn.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
