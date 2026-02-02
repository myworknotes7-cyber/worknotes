import sqlite3
import psycopg2

sqlite_conn = sqlite3.connect("worknotes.db")
pg_conn = psycopg2.connect(
    dbname="worknotes",
    user="worknotes",
    password="devpass",
    host="localhost",
    port="5432"
)

tables = ["users", "notes", "tags", "note_tags", "rules"]

def get_count_sqlite(table):
    cur = sqlite_conn.cursor()
    cur.execute(f"SELECT COUNT(*) FROM {table}")
    return cur.fetchone()[0]

def get_count_postgres(table):
    cur = pg_conn.cursor()
    cur.execute(f"SELECT COUNT(*) FROM {table}")
    return cur.fetchone()[0]

print("Сравнение количества записей:")
for t in tables:
    s_count = get_count_sqlite(t)
    p_count = get_count_postgres(t)
    print(f"{t:<12} | SQLite: {s_count:<5} | Postgres: {p_count:<5} | {'OK' if s_count == p_count else '⚠️ MISMATCH'}")

sqlite_conn.close()
pg_conn.close()
