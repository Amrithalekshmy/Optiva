import os
from pathlib import Path

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

SCHEMA = Path(__file__).with_name("schema.sql")
MIGRATIONS = Path(__file__).with_name("migrations")

def make_pool():
    return ConnectionPool(
        os.environ["DATABASE_URL"], min_size=1, max_size=8, open=False,
        kwargs={"row_factory": dict_row, "options": "-c search_path=optiva,pg_catalog"},
    )

def migrate(pool):
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(41204721)")
        conn.execute(SCHEMA.read_text(encoding="utf-8"))
        conn.execute("""CREATE TABLE IF NOT EXISTS schema_migrations (
            version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
        )""")
        applied = {row["version"] for row in conn.execute("SELECT version FROM schema_migrations")}
        for migration in sorted(MIGRATIONS.glob("*.sql")):
            if migration.name not in applied:
                conn.execute(migration.read_text(encoding="utf-8"))
                conn.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (migration.name,))
