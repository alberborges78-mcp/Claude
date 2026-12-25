"""Restore a D1 SQL export in memory and verify the expected catalog."""

import sqlite3
import sys
from contextlib import closing
from pathlib import Path


def authorize(action, first, second, database, trigger):
    if action in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH):
        return sqlite3.SQLITE_DENY
    if action == sqlite3.SQLITE_FUNCTION and second == "load_extension":
        return sqlite3.SQLITE_DENY
    return sqlite3.SQLITE_OK


def main(path, *expected_tables):
    with closing(sqlite3.connect(":memory:")) as database:
        database.set_authorizer(authorize)
        database.executescript(Path(path).read_text(encoding="utf-8-sig"))
        tables = {
            name for (name,) in database.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        if not tables or not set(expected_tables).issubset(tables):
            raise ValueError("catálogo incompleto")
        if database.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise ValueError("integridade SQLite divergente")
        if database.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("referências estrangeiras divergentes")


if __name__ == "__main__":
    try:
        main(*sys.argv[1:])
    except (OSError, UnicodeError, sqlite3.Error, ValueError):
        sys.exit("A restauração local do backup D1 falhou.")
