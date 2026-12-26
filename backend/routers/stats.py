"""Live library statistics for the homepage and the librarian dashboard."""

from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends

from lib.dates import as_utc
from lib.db import db
from lib.security import require_admin
from models.models import AdminStats, CategorySlice, LibraryStats, TrendPoint, utcnow

router = APIRouter()


@router.get("/stats", response_model=LibraryStats)
async def library_stats():
    total_titles = await db.books.count_documents({})
    agg = await db.books.aggregate(
        [{"$group": {"_id": None, "copies": {"$sum": "$total_copies"}, "available": {"$sum": "$available_copies"}}}]
    ).to_list(1)
    total_copies = agg[0]["copies"] if agg else 0
    available = agg[0]["available"] if agg else 0
    registered = await db.users.count_documents({"role": "student"})

    cats = await db.categories.find().to_list(50)
    counts: dict[str, int] = defaultdict(int)
    for doc in await db.books.find({}, {"category": 1}).to_list(1000):
        counts[doc["category"]] += 1
    popular = sorted(cats, key=lambda c: counts.get(c["slug"], 0), reverse=True)[:4]
    fagg = await db.feedback.aggregate([{"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}}]).to_list(1)
    return LibraryStats(
        total_titles=total_titles,
        total_copies=total_copies,
        available_copies=available,
        borrowed_copies=max(total_copies - available, 0),
        registered_students=registered,
        average_rating=round(fagg[0]["avg"], 2) if fagg else 0.0,
        feedback_count=fagg[0]["n"] if fagg else 0,
        popular_categories=[
            {
                "slug": c["slug"],
                "name": c["name"],
                "description": c.get("description", ""),
                "color": c.get("color", "#38BDF8"),
                "book_count": counts.get(c["slug"], 0),
                "total_copies": 0,
            }
            for c in popular
        ],
    )


@router.get("/admin/stats", response_model=AdminStats)
async def admin_stats(admin: dict = Depends(require_admin)):
    now = utcnow()
    total_titles = await db.books.count_documents({})
    agg = await db.books.aggregate(
        [{"$group": {"_id": None, "copies": {"$sum": "$total_copies"}, "available": {"$sum": "$available_copies"}}}]
    ).to_list(1)
    total_copies = agg[0]["copies"] if agg else 0
    available = agg[0]["available"] if agg else 0
    pending = await db.borrow_requests.count_documents({"status": "pending"})

    overdue = 0
    active_loans = 0
    async for t in db.borrow_transactions.find({"status": "active"}, {"due_date": 1}):
        active_loans += 1
        if as_utc(t["due_date"]) < now:
            overdue += 1

    # Six-month circulation trend, anchored server-side.
    start = (now.replace(day=1) - timedelta(days=150)).replace(day=1)
    buckets: dict[str, dict[str, int]] = {}
    cursor_month = start
    while cursor_month <= now:
        key = cursor_month.strftime("%Y-%m")
        buckets[key] = {"label": cursor_month.strftime("%b"), "borrowed": 0, "returned": 0}
        cursor_month = (cursor_month.replace(day=28) + timedelta(days=7)).replace(day=1)

    async for t in db.borrow_transactions.find({"borrow_date": {"$gte": start}}, {"borrow_date": 1, "return_date": 1}):
        key = as_utc(t["borrow_date"]).strftime("%Y-%m")
        if key in buckets:
            buckets[key]["borrowed"] += 1
        if t.get("return_date"):
            rkey = as_utc(t["return_date"]).strftime("%Y-%m")
            if rkey in buckets:
                buckets[rkey]["returned"] += 1

    trend = [TrendPoint(month=v["label"], borrowed=v["borrowed"], returned=v["returned"]) for _, v in sorted(buckets.items())]

    cats = {c["slug"]: c for c in await db.categories.find().to_list(50)}
    dist: dict[str, dict[str, int]] = defaultdict(lambda: {"titles": 0, "copies": 0})
    async for b in db.books.find({}, {"category": 1, "total_copies": 1}):
        dist[b["category"]]["titles"] += 1
        dist[b["category"]]["copies"] += b.get("total_copies", 0)
    distribution = [
        CategorySlice(
            category=slug,
            name=cats.get(slug, {}).get("name", slug.title()),
            titles=v["titles"],
            copies=v["copies"],
        )
        for slug, v in sorted(dist.items(), key=lambda kv: -kv[1]["titles"])
    ]

    fagg = await db.feedback.aggregate([{"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}}]).to_list(1)
    registered = await db.users.count_documents({"role": "student"})

    return AdminStats(
        total_titles=total_titles,
        total_copies=total_copies,
        available_copies=available,
        borrowed_copies=max(total_copies - available, 0),
        registered_students=registered,
        pending_requests=pending,
        overdue_count=overdue,
        active_loans=active_loans,
        average_rating=round(fagg[0]["avg"], 2) if fagg else 0.0,
        trend=trend,
        category_distribution=distribution,
    )