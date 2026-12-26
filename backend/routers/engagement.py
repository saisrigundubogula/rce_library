"""Reading streaks and badges, computed server-side from the student's own loan history."""

import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

from lib.dates import as_utc
from lib.db import db
from lib.security import require_user
from models.models import Achievements, Badge, StreakMonth, utcnow

router = APIRouter()

MONTHS_SHOWN = 6


def _month_key(dt: datetime, tz: ZoneInfo) -> str:
    return as_utc(dt).astimezone(tz).strftime("%Y-%m")


def _prev_month(key: str) -> str:
    y, m = map(int, key.split("-"))
    return f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"


def _streak_ending(key: str, months: set[str]) -> int:
    n = 0
    while key in months:
        n += 1
        key = _prev_month(key)
    return n


@router.get("/my/achievements", response_model=Achievements)
async def my_achievements(user: dict = Depends(require_user)):
    tz = ZoneInfo(os.environ.get("APP_TZ") or "Asia/Kolkata")
    txns = await db.borrow_transactions.find(
        {"student_user_id": user["id"]}, {"_id": 0, "borrow_date": 1, "due_date": 1, "return_date": 1, "book_id": 1}
    ).to_list(2000)

    per_month: dict[str, int] = {}
    for t in txns:
        k = _month_key(t["borrow_date"], tz)
        per_month[k] = per_month.get(k, 0) + 1
    active_months = set(per_month)

    this_month = utcnow().astimezone(tz).strftime("%Y-%m")
    active_now = this_month in active_months
    # A streak stays alive through the current month until it ends without a borrow.
    current = _streak_ending(this_month if active_now else _prev_month(this_month), active_months)
    best = max((_streak_ending(k, active_months) for k in active_months), default=0)

    months: list[StreakMonth] = []
    key = this_month
    for _ in range(MONTHS_SHOWN):
        y, m = map(int, key.split("-"))
        months.append(StreakMonth(month=key, label=datetime(y, m, 1).strftime("%b"), count=per_month.get(key, 0)))
        key = _prev_month(key)
    months.reverse()

    total = len(txns)
    on_time = sum(1 for t in txns if t.get("return_date") and as_utc(t["return_date"]) <= as_utc(t["due_date"]) + timedelta(hours=12))
    book_ids = list({t["book_id"] for t in txns})
    categories = await db.books.distinct("category", {"id": {"$in": book_ids}}) if book_ids else []

    def badge(id_: str, name: str, desc: str, progress: int, target: int) -> Badge:
        return Badge(id=id_, name=name, description=desc, earned=progress >= target, progress=min(progress, target), target=target)

    badges = [
        badge("first-chapter", "First Chapter", "Borrow your first book", total, 1),
        badge("bookworm", "Bookworm", "Borrow 10 books", total, 10),
        badge("scholar", "Scholar", "Borrow 25 books", total, 25),
        badge("explorer", "Explorer", "Read from 5 different departments", len(categories), 5),
        badge("on-time", "On-Time Reader", "Return 15 books on or before the due date", on_time, 15),
        badge("hat-trick", "Half-Year Hero", "Keep a 6-month reading streak", best, 6),
    ]
    return Achievements(
        current_streak=current,
        best_streak=best,
        streak_active_this_month=active_now,
        total_borrowed=total,
        months=months,
        badges=badges,
    )