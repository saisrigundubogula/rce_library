"""Public category listing with live book counts."""

from fastapi import APIRouter

from lib.db import db
from models.models import CategoryInfo

router = APIRouter()


@router.get("/categories", response_model=list[CategoryInfo])
async def list_categories():
    cats = await db.categories.find().sort("name", 1).to_list(50)
    result: list[CategoryInfo] = []
    for cat in cats:
        book_count = await db.books.count_documents({"category": cat["slug"]})
        copies_doc = await db.books.aggregate(
            [{"$match": {"category": cat["slug"]}}, {"$group": {"_id": None, "copies": {"$sum": "$total_copies"}}}]
        ).to_list(1)
        result.append(
            CategoryInfo(
                slug=cat["slug"],
                name=cat["name"],
                description=cat.get("description", ""),
                color=cat.get("color", "#38BDF8"),
                book_count=book_count,
                total_copies=copies_doc[0]["copies"] if copies_doc else 0,
            )
        )
    result.sort(key=lambda c: c.book_count, reverse=True)
    return result