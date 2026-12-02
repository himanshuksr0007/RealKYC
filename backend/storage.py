"""Local SQLite persistence and audit integrity."""
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DATA_DIR = Path(os.getenv("REALKYC_DATA_DIR", Path(__file__).resolve().parents[1] / ".realkyc"))
GENESIS = "0" * 64

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clerk_identities (
    issuer TEXT NOT NULL, subject TEXT NOT NULL, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    PRIMARY KEY (issuer, subject)
);
CREATE TABLE IF NOT EXISTS logins (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_limits (
    bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS workflow_policies (
    user_id INTEGER PRIMARY KEY REFERENCES users(id), revision INTEGER NOT NULL, policy TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    expires INTEGER NOT NULL, face TEXT, document TEXT, sample_count INTEGER NOT NULL DEFAULT 0,
    stable_count INTEGER NOT NULL DEFAULT 0, face_anchor REAL, max_shift REAL NOT NULL DEFAULT 0, policy TEXT,
    camera_attempt TEXT, camera_state TEXT
);
CREATE TABLE IF NOT EXISTS audits (
    sequence INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, run_id TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id), payload TEXT NOT NULL,
    previous_hash TEXT NOT NULL, hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_owner ON audits(user_id, sequence DESC);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audits
BEGIN SELECT RAISE(ABORT, 'Audit records are append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audits
BEGIN SELECT RAISE(ABORT, 'Audit records are append-only'); END;
"""


@contextmanager
def database(write=False):
    connection = sqlite3.connect(DATA_DIR / "realkyc.sqlite3", timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        if write:
            connection.execute("BEGIN IMMEDIATE")
        yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize():
    DATA_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    with database() as db:
        db.execute("PRAGMA journal_mode = WAL")
        db.executescript(SCHEMA)
    with database(write=True) as db:
        columns = {row["name"] for row in db.execute("PRAGMA table_info(runs)")}
        if "face_anchor" not in columns:
            db.execute("ALTER TABLE runs ADD COLUMN face_anchor REAL")
        if "max_shift" not in columns:
            db.execute("ALTER TABLE runs ADD COLUMN max_shift REAL NOT NULL DEFAULT 0")
        if "policy" not in columns:
            db.execute("ALTER TABLE runs ADD COLUMN policy TEXT")
        if "camera_attempt" not in columns:
            db.execute("ALTER TABLE runs ADD COLUMN camera_attempt TEXT")
        if "camera_state" not in columns:
            db.execute("ALTER TABLE runs ADD COLUMN camera_state TEXT")
        key_path = DATA_DIR / "audit.key"
        if not key_path.exists():
            descriptor = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, "wb") as key_file:
                key_file.write(secrets.token_bytes(32))
        if len(key_path.read_bytes()) != 32:
            raise RuntimeError("Audit key is unreadable or invalid")


def canonical(value):
    return json.dumps(value, ensure_ascii=True, separators=(",", ":"), sort_keys=True)


def signature(sequence, owner, previous, payload):
    key = (DATA_DIR / "audit.key").read_bytes()
    message = canonical([sequence, owner, previous, payload])
    return hmac.new(key, message.encode(), hashlib.sha256).hexdigest()


def append_audit(db, owner, record):
    head = db.execute("SELECT sequence, hash FROM audits ORDER BY sequence DESC LIMIT 1").fetchone()
    sequence = head["sequence"] + 1 if head else 1
    previous = head["hash"] if head else GENESIS
    payload = canonical(record)
    digest = signature(sequence, owner, previous, payload)
    db.execute(
        "INSERT INTO audits VALUES (?, ?, ?, ?, ?, ?, ?)",
        (sequence, record["audit_id"], record["session_id"], owner, payload, previous, digest),
    )
    return {**record, "hash": digest, "previous_hash": previous}


def audit_record(row):
    return {**json.loads(row["payload"]), "hash": row["hash"], "previous_hash": row["previous_hash"]}


def chain_valid(db):
    previous = GENESIS
    for sequence, row in enumerate(db.execute("SELECT * FROM audits ORDER BY sequence"), 1):
        expected = signature(sequence, row["user_id"], previous, row["payload"])
        if row["sequence"] != sequence or row["previous_hash"] != previous or not hmac.compare_digest(row["hash"], expected):
            return False
        previous = row["hash"]
    return True
