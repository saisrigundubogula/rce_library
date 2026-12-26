"""Reading streaks and badges, computed server-side from the student's own loan history."""

import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

from lib.dates import as_utc
from lib.db import db
from lib.security import require_user
from models.models import Achievements, Badge, DepartmentStanding, Leaderboard, StreakMonth, utcnow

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


def _current_streak(months: set[str], this_month: str) -> int:
    return _streak_ending(this_month if this_month in months else _prev_month(this_month), months)


@router.get("/leaderboard", response_model=Leaderboard)
async def department_leaderboard(user: dict = Depends(require_user)):
    """Department-level aggregates only — no other student's name or record is ever returned."""
    tz = ZoneInfo(os.environ.get("APP_TZ") or "Asia/Kolkata")
    now_local = utcnow().astimezone(tz)
    this_month = now_local.strftime("%Y-%m")

    students = await db.users.find({"role": "student"}, {"_id": 0, "id": 1, "department": 1}).to_list(5000)
    months_by_student: dict[str, set[str]] = {s["id"]: set() for s in students}
    books_month: dict[str, int] = {s["id"]: 0 for s in students}
    total_by_student: dict[str, int] = {s["id"]: 0 for s in students}
    async for t in db.borrow_transactions.find(
        {"student_user_id": {"$in": list(months_by_student)}}, {"_id": 0, "student_user_id": 1, "borrow_date": 1}
    ):
        sid, key = t["student_user_id"], _month_key(t["borrow_date"], tz)
        months_by_student[sid].add(key)
        total_by_student[sid] += 1
        if key == this_month:
            books_month[sid] += 1

    streak = {sid: _current_streak(ms, this_month) for sid, ms in months_by_student.items()}
    by_dept: dict[str, list[str]] = {}
    for s in students:
        by_dept.setdefault(s["department"], []).append(s["id"])

    rows = []
    for dept, ids in by_dept.items():
        streaks = [streak[i] for i in ids]
        rows.append(
            {
                "department": dept,
                "students": len(ids),
                "active_readers": sum(1 for i in ids if books_month[i] > 0),
                "books_this_month": sum(books_month[i] for i in ids),
                "avg_streak": round(sum(streaks) / len(ids), 1),
                "top_streak": max(streaks, default=0),
                "is_mine": dept == user.get("department"),
            }
        )
    # Ranked by average streak (fair to small departments), then this month's books.
    rows.sort(key=lambda r: (-r["avg_streak"], -r["books_this_month"], r["department"]))
    departments = [DepartmentStanding(rank=i + 1, **r) for i, r in enumerate(rows)]

    my_rank = None
    dept_ids = by_dept.get(user.get("department", ""), [])
    if user.get("role") == "student" and user["id"] in dept_ids:
        ordered = sorted(dept_ids, key=lambda i: (-streak[i], -total_by_student[i]))
        my_rank = ordered.index(user["id"]) + 1

    return Leaderboard(
        month_label=now_local.strftime("%B %Y"),
        departments=departments,
        my_department=user.get("department") if user.get("role") == "student" else None,
        my_streak=streak.get(user["id"], 0),
        my_rank_in_department=my_rank,
        department_size=len(dept_ids),
    )