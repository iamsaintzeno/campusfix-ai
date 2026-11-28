import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from models import Issue


def _resolve_database_path() -> Path:
    configured = os.getenv("DATABASE_PATH", "").strip()
    if configured:
        return Path(configured).expanduser()
    return Path(__file__).with_name("campusfix.db")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


DATABASE_PATH = _resolve_database_path()

CREATE_ISSUES_SQL = """
CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    location TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN (
        'Electrical', 'Network', 'Cleanliness', 'Water', 'Furniture', 'Other'
    )),
    priority TEXT NOT NULL CHECK (priority IN ('High', 'Medium', 'Low')),
    summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'Resolved')),
    created_at TEXT NOT NULL,
    resolved_at TEXT
)
"""

DEMO_ISSUES = [
    (
        "Wi-Fi not working in Lab 3",
        "The Wi-Fi is unavailable for all computers in the lab.",
        "Computer Lab 3",
        "Network",
        "High",
        "Wi-Fi unavailable for computers in Computer Lab 3",
        _now(),
    ),
    (
        "Broken fan in Room 204",
        "The ceiling fan has stopped working during class.",
        "Room 204",
        "Electrical",
        "Medium",
        "Broken ceiling fan in Room 204",
        _now(),
    ),
    (
        "Water leakage near Block B",
        "Water is leaking from a pipe near the hallway.",
        "Block B hallway",
        "Water",
        "High",
        "Water leaking from a pipe in the Block B hallway",
        _now(),
    ),
    (
        "Dirty classroom in Block A",
        "The classroom needs cleaning after the previous session.",
        "Block A, Room 108",
        "Cleanliness",
        "Medium",
        "Classroom needs cleaning in Block A, Room 108",
        _now(),
    ),
]


def get_connection() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("PRAGMA synchronous=NORMAL")
    connection.execute("PRAGMA busy_timeout=5000")
    return connection


def initialize_database() -> None:
    with closing(get_connection()) as connection:
        with connection:
            connection.execute(CREATE_ISSUES_SQL)
            _migrate(connection)
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_issues_created_at "
                "ON issues(created_at DESC)"
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_issues_priority ON issues(priority)"
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status)"
            )
            connection.execute(
                "CREATE TABLE IF NOT EXISTS app_meta ("
                "key TEXT PRIMARY KEY, value TEXT NOT NULL)"
            )

            has_issues = connection.execute(
                "SELECT COUNT(*) FROM issues"
            ).fetchone()[0] > 0
            seeded = connection.execute(
                "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('seeded', '1')"
            )
            # Only seed a brand-new database. Existing databases (including ones
            # created before app_meta existed) are left untouched.
            if not has_issues and seeded.rowcount == 1:
                connection.executemany(
                    """
                    INSERT INTO issues
                        (title, description, location, category, priority,
                         summary, status, created_at, resolved_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, NULL)
                    """,
                    DEMO_ISSUES,
                )


def _migrate(connection: sqlite3.Connection) -> None:
    columns = {
        row["name"] for row in connection.execute("PRAGMA table_info(issues)")
    }
    if "resolved_at" not in columns:
        connection.execute("ALTER TABLE issues ADD COLUMN resolved_at TEXT")


def ping() -> bool:
    with closing(get_connection()) as connection:
        connection.execute("SELECT 1").fetchone()
    return True


def list_issues(
    priority: str | None = None,
    status: str | None = None,
    search: str | None = None,
) -> list[Issue]:
    clauses: list[str] = []
    params: list[str] = []

    if priority:
        clauses.append("priority = ?")
        params.append(priority)
    if status:
        clauses.append("status = ?")
        params.append(status)
    if search and search.strip():
        like = f"%{search.strip()}%"
        clauses.append(
            "(title LIKE ? OR description LIKE ? OR location LIKE ? OR summary LIKE ?)"
        )
        params.extend([like, like, like, like])

    where = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    with closing(get_connection()) as connection:
        rows = connection.execute(
            f"SELECT * FROM issues{where} ORDER BY created_at DESC, id DESC",
            params,
        ).fetchall()
    return [Issue(**dict(row)) for row in rows]


def get_issue(issue_id: int) -> Issue | None:
    with closing(get_connection()) as connection:
        row = connection.execute(
            "SELECT * FROM issues WHERE id = ?", (issue_id,)
        ).fetchone()
    return Issue(**dict(row)) if row else None


def create_issue(
    title: str,
    description: str,
    location: str,
    category: str,
    priority: str,
    summary: str,
) -> Issue:
    with closing(get_connection()) as connection:
        with connection:
            cursor = connection.execute(
                """
                INSERT INTO issues
                    (title, description, location, category, priority,
                     summary, status, created_at, resolved_at)
                VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, NULL)
                """,
                (title, description, location, category, priority, summary, _now()),
            )
            row = connection.execute(
                "SELECT * FROM issues WHERE id = ?", (cursor.lastrowid,)
            ).fetchone()
    return Issue(**dict(row))


def resolve_issue(issue_id: int) -> Issue | None:
    with closing(get_connection()) as connection:
        with connection:
            cursor = connection.execute(
                """
                UPDATE issues
                SET status = 'Resolved', resolved_at = COALESCE(resolved_at, ?)
                WHERE id = ?
                """,
                (_now(), issue_id),
            )
            if cursor.rowcount == 0:
                return None
            row = connection.execute(
                "SELECT * FROM issues WHERE id = ?", (issue_id,)
            ).fetchone()
    return Issue(**dict(row))


def reopen_issue(issue_id: int) -> Issue | None:
    with closing(get_connection()) as connection:
        with connection:
            cursor = connection.execute(
                """
                UPDATE issues
                SET status = 'Open', resolved_at = NULL
                WHERE id = ?
                """,
                (issue_id,),
            )
            if cursor.rowcount == 0:
                return None
            row = connection.execute(
                "SELECT * FROM issues WHERE id = ?", (issue_id,)
            ).fetchone()
    return Issue(**dict(row))


def delete_issue(issue_id: int) -> bool:
    with closing(get_connection()) as connection:
        with connection:
            cursor = connection.execute(
                "DELETE FROM issues WHERE id = ?", (issue_id,)
            )
            return cursor.rowcount > 0


def issue_stats() -> dict[str, int]:
    with closing(get_connection()) as connection:
        row = connection.execute(
            """
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(priority = 'High'), 0) AS high,
                COALESCE(SUM(priority = 'Medium'), 0) AS medium,
                COALESCE(SUM(priority = 'Low'), 0) AS low,
                COALESCE(SUM(status = 'Open'), 0) AS open,
                COALESCE(SUM(status = 'Resolved'), 0) AS resolved,
                COALESCE(SUM(priority = 'High' AND status = 'Open'), 0) AS high_open
            FROM issues
            """
        ).fetchone()
    return {key: int(row[key]) for key in row.keys()}
