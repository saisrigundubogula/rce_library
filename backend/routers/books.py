"""Book catalogue: public search/browse plus librarian-only CRUD and cover upload."""

import re
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from lib.db import db
from lib.security import require_librarian
from models.models import Book, BookCreate, BookListResponse, BookUpdate, utcnow
from storage import APP_NAME, MIME_TYPES, get_object, put_object

router = APIRouter()

SEARCH_FIELDS = [
    "title",
    "author",
    "publisher",
    "isbn",
    "description",
    "subject",
    "shelf_number",
    "category_name",
    "book_code",
]
MAX_COVER_BYTES = 5 * 1024 * 1024


def _book(doc: dict) -> Book:
    return Book(**{k: v for k, v in doc.items() if k != "_id" and k != "password_hash"})


def _search_query(q: str) -> dict:
    escaped = re.escape(q.strip())
    return {"$or": [{field: {"$regex": escaped, "$options": "i"}} for field in SEARCH_FIELDS]}


@router.get("/books", response_model=BookListResponse)
async def list_books(
    q: str = Query(default="", max_length=200),
    category: str = Query(default="all", max_length=60),
    availability: str = Query(default="all", pattern="^(all|available|borrowed)$"),
    sort: str = Query(default="recent", pattern="^(recent|title|popular)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=48),
):
    query: dict = {}
    if q.strip():
        query.update(_search_query(q))
    if category and category != "all":
        query["category"] = category
    if availability == "available":
        query["available_copies"] = {"$gt": 0}
    elif availability == "borrowed":
        query["available_copies"] = {"$lte": 0}

    order = {"recent": [("created_at", -1)], "title": [("title", 1)], "popular": [("times_borrowed", -1)]}[
        sort
    ]
    total = await db.books.count_documents(query)
    docs = await db.books.find(query).sort(order).skip((page - 1) * limit).limit(limit).to_list(limit)
    return BookListResponse(items=[_book(d) for d in docs], total=total, page=page, limit=limit)


@router.get("/books/featured", response_model=list[Book])
async def featured_books(limit: int = Query(default=6, ge=1, le=12)):
    docs = await db.books.find({"featured": True}).sort("times_borrowed", -1).to_list(limit)
    return [_book(d) for d in docs]


@router.get("/books/recent", response_model=list[Book])
async def recent_books(limit: int = Query(default=8, ge=1, le=12)):
    docs = await db.books.find().sort("created_at", -1).to_list(limit)
    return [_book(d) for d in docs]


@router.get("/books/{book_id}", response_model=Book)
async def get_book(book_id: str):
    doc = await db.books.find_one({"id": book_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Book not found")
    return _book(doc)


@router.post("/books", response_model=Book, status_code=201)
async def create_book(body: BookCreate, admin: dict = Depends(require_librarian)):
    cat = await db.categories.find_one({"slug": body.category})
    count = await db.books.count_documents({}) + 1
    prefix = "".join(w[0] for w in (cat or {}).get("name", "GEN").upper().split() if w.isalnum()) or "GEN"
    doc = body.model_dump()
    doc.update(
        {
            "id": str(uuid.uuid4()),
            "book_code": f"RCE-{prefix}-{count:03d}",
            "category_name": (cat or {}).get("name", body.category.title()),
            "available_copies": body.total_copies,
            "cover_path": None,
            "cover_lookup_status": None,
            "times_borrowed": 0,
            "created_at": utcnow(),
        }
    )
    await db.books.insert_one(doc.copy())
    return _book(doc)


@router.put("/books/{book_id}", response_model=Book)
async def update_book(book_id: str, body: BookUpdate, admin: dict = Depends(require_librarian)):
    book = await db.books.find_one({"id": book_id})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")

    data = body.model_dump(exclude_unset=True)
    if "isbn" in data and data["isbn"] != book.get("isbn", ""):
        if (book.get("cover_path") or "").startswith("https://covers.openlibrary.org/b/isbn/"):
            data["cover_path"] = None
        data["cover_lookup_status"] = None
    if "total_copies" in data and "available_copies" not in data:
        active_loans = await db.borrow_transactions.count_documents(
            {"book_id": book_id, "status": "active"}
        )
        if data["total_copies"] < active_loans:
            raise HTTPException(
                status_code=409, detail="Total copies cannot go below the number currently on loan"
            )
        data["available_copies"] = data["total_copies"] - active_loans
    if "available_copies" in data:
        total = data.get("total_copies", book["total_copies"])
        if data["available_copies"] > total:
            raise HTTPException(status_code=409, detail="Available copies cannot exceed total copies")

    if "category" in data and data["category"] and data["category"] != book["category"]:
        cat = await db.categories.find_one({"slug": data["category"]})
        data["category_name"] = (cat or {}).get("name", data["category"].title())

    await db.books.update_one({"id": book_id}, {"$set": data})
    doc = await db.books.find_one({"id": book_id})
    return _book(doc)


@router.delete("/books/{book_id}")
async def delete_book(book_id: str, admin: dict = Depends(require_librarian)):
    book = await db.books.find_one({"id": book_id})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
    active = await db.borrow_transactions.count_documents({"book_id": book_id, "status": "active"})
    if active:
        raise HTTPException(
            status_code=409, detail="Cannot delete: copies of this book are still on loan"
        )
    await db.books.delete_one({"id": book_id})
    await db.borrow_requests.update_many({"book_id": book_id, "status": "pending"}, {"$set": {"status": "rejected", "rejection_reason": "Book removed from catalogue"}})
    return {"ok": True}


@router.post("/books/{book_id}/cover", response_model=Book)
async def upload_cover(book_id: str, file: UploadFile = File(...), admin: dict = Depends(require_librarian)):
    book = await db.books.find_one({"id": book_id})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
    data = await file.read()
    if len(data) > MAX_COVER_BYTES:
        raise HTTPException(status_code=413, detail="Cover image must be 5 MB or smaller")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in ("jpg", "jpeg", "png", "webp"):
        raise HTTPException(status_code=415, detail="Cover must be a JPG, PNG or WebP image")
    content_type = MIME_TYPES[ext]
    path = f"{APP_NAME}/covers/{uuid.uuid4()}.{ext}"
    try:
        await run_in_threadpool(put_object, path, data, content_type)
    except Exception:
        raise HTTPException(status_code=502, detail="Cover upload failed. Please try again shortly")
    await db.books.update_one(
        {"id": book_id},
        {"$set": {"cover_path": path, "cover_lookup_status": "available"}},
    )
    doc = await db.books.find_one({"id": book_id})
    return _book(doc)


@router.get("/files/covers/{path:path}")
async def serve_cover(path: str):
    """Public catalogue asset: <img src> cannot send headers, so no auth here — the path
    must be referenced by a book record to exist at all."""
    if not await db.books.find_one({"cover_path": path}):
        raise HTTPException(status_code=404, detail="Cover not found")
    try:
        data, content_type = await run_in_threadpool(get_object, path)
    except Exception:
        raise HTTPException(status_code=404, detail="Cover not found")
    return Response(content=data, media_type=content_type, headers={"Cache-Control": "public, max-age=86400"})