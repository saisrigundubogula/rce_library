"""Feedback and suggestions: anyone can submit, librarians review."""

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.db import db
from lib.security import current_user, require_librarian
from models.models import Feedback, FeedbackCreate, FeedbackList, new_id

router = APIRouter()

ALLOWED_CATEGORIES = {"experience", "usability", "availability", "suggestion", "general"}


@router.post("/feedback", response_model=Feedback, status_code=201)
async def submit_feedback(body: FeedbackCreate, user: dict | None = Depends(current_user)):
    if body.category not in ALLOWED_CATEGORIES:
        raise HTTPException(status_code=422, detail="Choose a valid feedback category")
    doc = body.model_dump()
    doc.update(
        {
            "id": new_id(),
            "email": body.email or None,
            "student_ref": user["student_id"] if user else None,
        }
    )
    feedback = Feedback(**doc)
    await db.feedback.insert_one(feedback.model_dump())
    return feedback


@router.get("/feedback", response_model=FeedbackList)
async def list_feedback(limit: int = Query(default=50, ge=1, le=200), admin: dict = Depends(require_librarian)):
    docs = await db.feedback.find().sort("created_at", -1).to_list(limit)
    agg = await db.feedback.aggregate([{"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}}]).to_list(1)
    items = [Feedback(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]
    return FeedbackList(items=items, average_rating=round(agg[0]["avg"], 2) if agg else 0.0, total=agg[0]["n"] if agg else 0)