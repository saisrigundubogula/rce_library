"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""


import logging
import os
import certifi
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(
    mongo_url,
    tlsCAFile=certifi.where()
)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "users": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("email", ASCENDING)], name="email", unique=True),
        IndexModel([("student_id", ASCENDING)], name="student_id", unique=True),
        IndexModel([("role", ASCENDING)], name="role"),
    ],
    "categories": [IndexModel([("slug", ASCENDING)], name="slug", unique=True)],
    "books": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("category", ASCENDING)], name="category"),
        IndexModel([("featured", ASCENDING)], name="featured"),
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
        IndexModel([("times_borrowed", DESCENDING)], name="times_borrowed_desc"),
        IndexModel([("cover_path", ASCENDING)], name="cover_path"),
    ],
    "borrow_requests": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status_created"),
        IndexModel([("student_user_id", ASCENDING), ("created_at", DESCENDING)], name="student_created"),
        IndexModel([("book_id", ASCENDING), ("student_user_id", ASCENDING), ("status", ASCENDING)], name="book_student_status"),
    ],
    "borrow_transactions": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("status", ASCENDING)], name="status"),
        IndexModel([("student_user_id", ASCENDING), ("borrow_date", DESCENDING)], name="student_borrowed"),
        IndexModel([("book_id", ASCENDING), ("student_user_id", ASCENDING), ("status", ASCENDING)], name="book_student_status"),
        IndexModel([("due_date", ASCENDING)], name="due_date"),
    ],
    "notifications": [
        IndexModel([("student_user_id", ASCENDING), ("created_at", DESCENDING)], name="student_created"),
    ],
    "feedback": [IndexModel([("created_at", DESCENDING)], name="created_at_desc")],
    "chatbot_conversations": [
        IndexModel([("session_id", ASCENDING), ("created_at", ASCENDING)], name="session_created"),
    ],
    "reminder_log": [
        IndexModel([("txn_id", ASCENDING), ("kind", ASCENDING)], name="txn_kind", unique=True),
    ],
    "reminder_runs": [IndexModel([("trigger", ASCENDING), ("started_at", DESCENDING)], name="trigger_started")],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True)],
    "password_resets": [
        IndexModel([("token_hash", ASCENDING)], name="token_hash", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
