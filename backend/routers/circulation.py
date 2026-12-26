"""The genuine borrowing workflow: requests → librarian approval → loans → returns.

Inventory moves only here, on the server, behind guarded atomic updates — a request
can never decrement stock below zero and students can never touch anyone else's data.
"""

import re
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from lib.dates import as_utc
from lib.db import db
from lib.security import require_librarian, require_user
from models.models import (
    BorrowRequest,
    BorrowRequestCreate,
    BookIssue,
    BorrowTransaction,
    Notification,
    RejectBody,
    StudentRow,
    StudentHistory,
    new_id,
    utcnow,
)

router = APIRouter()

LOAN_DAYS = 14
MAX_ACTIVE_LOANS = 3


def _req(doc: dict) -> BorrowRequest:
    return BorrowRequest(**{k: v for k, v in doc.items() if k != "_id"})


def _txn(doc: dict) -> BorrowTransaction:
    return BorrowTransaction(**{k: v for k, v in doc.items() if k != "_id"})


async def _notify(student_user_id: str, title: str, body: str, kind: str = "info") -> None:
    await db.notifications.insert_one(
        Notification(student_user_id=student_user_id, title=title, body=body, kind=kind).model_dump()
    )


# --- student endpoints ------------------------------------------------------

@router.post("/borrow-requests", response_model=BorrowRequest, status_code=201)
async def create_request(body: BorrowRequestCreate, user: dict = Depends(require_user)):
    book = await db.books.find_one({"id": body.book_id})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
    if book["available_copies"] <= 0:
        raise HTTPException(status_code=409, detail="This book has no available copies right now")

    if await db.borrow_requests.find_one(
        {"book_id": body.book_id, "student_user_id": user["id"], "status": "pending"}
    ):
        raise HTTPException(status_code=409, detail="You already have a pending request for this book")
    if await db.borrow_transactions.find_one(
        {"book_id": body.book_id, "student_user_id": user["id"], "status": "active"}
    ):
        raise HTTPException(status_code=409, detail="You have already borrowed this book — record the return first")
    active_count = await db.borrow_transactions.count_documents(
        {"student_user_id": user["id"], "status": "active"}
    )
    if active_count >= MAX_ACTIVE_LOANS:
        raise HTTPException(
            status_code=409, detail=f"Borrowing limit reached ({MAX_ACTIVE_LOANS} books at a time)"
        )

    req = BorrowRequest(
        book_id=book["id"],
        book_title=book["title"],
        book_code=book.get("book_code", ""),
        student_user_id=user["id"],
        student_ref=user["student_id"],
        student_name=user["full_name"],
        note=(body.note or "").strip() or None,
    )
    await db.borrow_requests.insert_one(req.model_dump())
    return req


@router.get("/my/requests", response_model=list[BorrowRequest])
async def my_requests(user: dict = Depends(require_user)):
    docs = await db.borrow_requests.find({"student_user_id": user["id"]}).sort("created_at", -1).to_list(200)
    return [_req(d) for d in docs]


@router.get("/my/transactions", response_model=list[BorrowTransaction])
async def my_transactions(user: dict = Depends(require_user)):
    docs = await db.borrow_transactions.find({"student_user_id": user["id"]}).sort("borrow_date", -1).to_list(200)
    return [_txn(d) for d in docs]


@router.get("/my/notifications", response_model=list[Notification])
async def my_notifications(user: dict = Depends(require_user)):
    docs = await db.notifications.find({"student_user_id": user["id"]}).sort("created_at", -1).to_list(100)
    return [Notification(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]


@router.post("/my/notifications/read-all")
async def read_all_notifications(user: dict = Depends(require_user)):
    await db.notifications.update_many({"student_user_id": user["id"]}, {"$set": {"is_read": True}})
    return {"ok": True}


@router.post("/my/transactions/{txn_id}/renew", response_model=BorrowTransaction)
async def request_renewal(txn_id: str, user: dict = Depends(require_user)):
    # Ownership is part of the filter: a student can never touch another student's loan.
    txn = await db.borrow_transactions.find_one({"id": txn_id, "student_user_id": user["id"]})
    if not txn:
        raise HTTPException(status_code=404, detail="Loan not found")
    if txn["status"] != "active":
        raise HTTPException(status_code=409, detail="This book has already been returned")
    if txn.get("renewed") or txn.get("renewal_status") in ("approved", "rejected"):
        raise HTTPException(status_code=409, detail="Each loan can be renewed only once")
    if txn.get("renewal_status") == "pending":
        raise HTTPException(status_code=409, detail="Your renewal request is already with the librarian")
    if as_utc(txn["due_date"]) < utcnow():
        raise HTTPException(status_code=409, detail="Overdue books can't be renewed — please return it to the desk")
    # Guarded update so two quick clicks can't create two requests.
    res = await db.borrow_transactions.update_one(
        {"id": txn_id, "status": "active", "renewal_status": {"$in": [None]}, "renewed": {"$ne": True}},
        {"$set": {"renewal_status": "pending", "renewal_requested_at": utcnow()}},
    )
    if res.modified_count == 0:
        raise HTTPException(status_code=409, detail="Your renewal request is already with the librarian")
    return _txn(await db.borrow_transactions.find_one({"id": txn_id}))


# --- librarian endpoints ----------------------------------------------------

@router.get("/borrow-requests", response_model=list[BorrowRequest])
async def all_requests(status: str = Query(default="all", pattern="^(all|pending|approved|rejected)$"), admin: dict = Depends(require_librarian)):
    query = {} if status == "all" else {"status": status}
    docs = await db.borrow_requests.find(query).sort("created_at", -1).to_list(300)
    return [_req(d) for d in docs]


@router.post("/borrow-requests/{request_id}/approve", response_model=BorrowTransaction)
async def approve_request(request_id: str, admin: dict = Depends(require_librarian)):
    req_doc = await db.borrow_requests.find_one({"id": request_id})
    if not req_doc:
        raise HTTPException(status_code=404, detail="Request not found")
    if req_doc["status"] != "pending":
        raise HTTPException(status_code=409, detail="This request was already decided")

    # Guarded decrement: only fires when a copy is truly available → no negative inventory.
    updated_book = await db.books.find_one_and_update(
        {"id": req_doc["book_id"], "available_copies": {"$gt": 0}},
        {"$inc": {"available_copies": -1, "times_borrowed": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated_book:
        raise HTTPException(status_code=409, detail="No available copies left for this book")

    txn = BorrowTransaction(
        book_id=req_doc["book_id"],
        book_title=req_doc["book_title"],
        book_code=req_doc.get("book_code", ""),
        student_user_id=req_doc["student_user_id"],
        student_ref=req_doc["student_ref"],
        student_name=req_doc["student_name"],
        due_date=utcnow() + timedelta(days=LOAN_DAYS),
    )
    await db.borrow_transactions.insert_one(txn.model_dump())
    await db.borrow_requests.update_one(
        {"id": request_id}, {"$set": {"status": "approved", "decided_at": utcnow()}}
    )
    await _notify(
        req_doc["student_user_id"],
        "Request approved",
        f"'{req_doc['book_title']}' is approved for borrowing. Due in {LOAN_DAYS} days — collect it from the circulation desk.",
        "success",
    )
    return txn


@router.post("/borrow-requests/{request_id}/reject", response_model=BorrowRequest)
async def reject_request(request_id: str, body: RejectBody, admin: dict = Depends(require_librarian)):
    req_doc = await db.borrow_requests.find_one({"id": request_id})
    if not req_doc:
        raise HTTPException(status_code=404, detail="Request not found")
    if req_doc["status"] != "pending":
        raise HTTPException(status_code=409, detail="This request was already decided")
    await db.borrow_requests.update_one(
        {"id": request_id},
        {"$set": {"status": "rejected", "decided_at": utcnow(), "rejection_reason": body.reason or "Not approved this time"}},
    )
    await _notify(
        req_doc["student_user_id"],
        "Request declined",
        f"Your request for '{req_doc['book_title']}' was declined. {body.reason}".strip(),
        "warning",
    )
    doc = await db.borrow_requests.find_one({"id": request_id})
    return _req(doc)


@router.get("/transactions", response_model=list[BorrowTransaction])
async def all_transactions(
    status: str = Query(default="all", pattern="^(all|active|returned)$"),
    limit: int = Query(default=50, ge=1, le=300),
    admin: dict = Depends(require_librarian),
):
    query = {} if status == "all" else {"status": status}
    docs = await db.borrow_transactions.find(query).sort("borrow_date", -1).to_list(limit)
    return [_txn(d) for d in docs]


@router.post("/transactions/issue", response_model=BorrowTransaction, status_code=201)
async def issue_book(body: BookIssue, admin: dict = Depends(require_librarian)):
    identifier = body.student_identifier.strip()
    student = await db.users.find_one(
        {
            "role": "student",
            "$or": [
                {"student_id": identifier.upper()},
                {"email": identifier.lower()},
            ],
        }
    )
    if not student:
        raise HTTPException(status_code=404, detail="Registered student not found")

    book = await db.books.find_one({"id": body.book_id})
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
    if await db.borrow_transactions.find_one(
        {"book_id": body.book_id, "student_user_id": student["id"], "status": "active"}
    ):
        raise HTTPException(status_code=409, detail="This student already has this book on loan")
    active_count = await db.borrow_transactions.count_documents(
        {"student_user_id": student["id"], "status": "active"}
    )
    if active_count >= MAX_ACTIVE_LOANS:
        raise HTTPException(
            status_code=409, detail=f"Borrowing limit reached ({MAX_ACTIVE_LOANS} books at a time)"
        )

    updated_book = await db.books.find_one_and_update(
        {"id": body.book_id, "available_copies": {"$gt": 0}},
        {"$inc": {"available_copies": -1, "times_borrowed": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated_book:
        raise HTTPException(status_code=409, detail="No available copies left for this book")

    txn = BorrowTransaction(
        book_id=updated_book["id"],
        book_title=updated_book["title"],
        book_code=updated_book.get("book_code", ""),
        student_user_id=student["id"],
        student_ref=student["student_id"],
        student_name=student["full_name"],
        due_date=utcnow() + timedelta(days=LOAN_DAYS),
    )
    try:
        await db.borrow_transactions.insert_one(txn.model_dump())
    except PyMongoError:
        await db.books.update_one(
            {"id": body.book_id, "available_copies": {"$lt": updated_book["total_copies"]}},
            {"$inc": {"available_copies": 1, "times_borrowed": -1}},
        )
        raise
    await _notify(
        student["id"],
        "Book issued",
        f"'{updated_book['title']}' was issued to you. Please return it by {txn.due_date:%d %b %Y}.",
        "success",
    )
    return txn


@router.post("/transactions/{txn_id}/return", response_model=BorrowTransaction)
async def record_return(txn_id: str, admin: dict = Depends(require_librarian)):
    txn_doc = await db.borrow_transactions.find_one({"id": txn_id})
    if not txn_doc:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if txn_doc["status"] == "returned":
        raise HTTPException(status_code=409, detail="This book was already returned")

    returned = utcnow()
    await db.borrow_transactions.update_one(
        {"id": txn_id, "status": "active"},
        {"$set": {"status": "returned", "return_date": returned}},
    )
    # Guarded increment: available copies can never exceed total copies
    # ($expr is required for a field-to-field comparison).
    await db.books.update_one(
        {"id": txn_doc["book_id"], "$expr": {"$lt": ["$available_copies", "$total_copies"]}},
        {"$inc": {"available_copies": 1}},
    )
    await _notify(
        txn_doc["student_user_id"],
        "Return recorded",
        f"'{txn_doc['book_title']}' was returned. Thank you!",
        "success",
    )
    doc = await db.borrow_transactions.find_one({"id": txn_id})
    return _txn(doc)


@router.get("/renewals", response_model=list[BorrowTransaction])
async def pending_renewals(admin: dict = Depends(require_librarian)):
    docs = await db.borrow_transactions.find({"status": "active", "renewal_status": "pending"}).sort("renewal_requested_at", 1).to_list(200)
    return [_txn(d) for d in docs]


@router.post("/transactions/{txn_id}/renewal/approve", response_model=BorrowTransaction)
async def approve_renewal(txn_id: str, admin: dict = Depends(require_librarian)):
    txn = await db.borrow_transactions.find_one({"id": txn_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Loan not found")
    new_due = as_utc(txn["due_date"]) + timedelta(days=LOAN_DAYS)
    res = await db.borrow_transactions.update_one(
        {"id": txn_id, "status": "active", "renewal_status": "pending"},
        {"$set": {"renewal_status": "approved", "renewed": True, "due_date": new_due}},
    )
    if res.modified_count == 0:
        raise HTTPException(status_code=409, detail="This renewal was already decided")
    # The new due date deserves a fresh "due soon" reminder: mark the old one superseded (kept as history).
    await db.reminder_log.update_one(
        {"txn_id": txn_id, "kind": "due_soon"}, {"$set": {"kind": "due_soon_superseded", "superseded_at": utcnow()}}
    )
    await _notify(
        txn["student_user_id"],
        "Renewal approved",
        f"'{txn['book_title']}' is renewed for {LOAN_DAYS} more days — new due date {new_due.strftime('%d %b %Y')}.",
        "success",
    )
    return _txn(await db.borrow_transactions.find_one({"id": txn_id}))


@router.post("/transactions/{txn_id}/renewal/reject", response_model=BorrowTransaction)
async def reject_renewal(txn_id: str, body: RejectBody, admin: dict = Depends(require_librarian)):
    txn = await db.borrow_transactions.find_one({"id": txn_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Loan not found")
    reason = body.reason.strip() or "Another student is waiting for this book"
    res = await db.borrow_transactions.update_one(
        {"id": txn_id, "status": "active", "renewal_status": "pending"},
        {"$set": {"renewal_status": "rejected", "renewal_reason": reason}},
    )
    if res.modified_count == 0:
        raise HTTPException(status_code=409, detail="This renewal was already decided")
    await _notify(
        txn["student_user_id"],
        "Renewal declined",
        f"Your renewal for '{txn['book_title']}' was declined: {reason}. Please return it by the original due date.",
        "warning",
    )
    return _txn(await db.borrow_transactions.find_one({"id": txn_id}))


@router.get("/students", response_model=list[StudentRow])
async def list_students(
    q: str = Query(default="", max_length=100),
    admin: dict = Depends(require_librarian),
):
    query: dict = {"role": "student"}
    if q.strip():
        pattern = re.escape(q.strip())
        query["$or"] = [
            {"full_name": {"$regex": pattern, "$options": "i"}},
            {"student_id": {"$regex": pattern, "$options": "i"}},
            {"email": {"$regex": pattern, "$options": "i"}},
            {"department": {"$regex": pattern, "$options": "i"}},
        ]
    docs = await db.users.find(query, {"password_hash": 0}).sort("created_at", -1).to_list(500)
    rows: list[StudentRow] = []
    for d in docs:
        active = await db.borrow_transactions.count_documents({"student_user_id": d["id"], "status": "active"})
        rows.append(
            StudentRow(
                id=d["id"],
                full_name=d["full_name"],
                student_id=d["student_id"],
                email=d["email"],
                department=d["department"],
                year_of_study=d["year_of_study"],
                active_borrows=active,
                created_at=d.get("created_at") or utcnow(),
            )
        )
    return rows


@router.get("/students/{student_id}", response_model=StudentHistory)
async def student_history(student_id: str, admin: dict = Depends(require_librarian)):
    student = await db.users.find_one(
        {"id": student_id, "role": "student"},
        {"_id": 0, "password_hash": 0},
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    docs = await db.borrow_transactions.find(
        {"student_user_id": student_id}, {"_id": 0}
    ).sort("borrow_date", -1).to_list(200)
    active = sum(t["status"] == "active" for t in docs)
    row = StudentRow(
        id=student["id"],
        full_name=student["full_name"],
        student_id=student["student_id"],
        email=student["email"],
        department=student["department"],
        year_of_study=student["year_of_study"],
        active_borrows=active,
        created_at=student.get("created_at") or utcnow(),
    )
    return StudentHistory(student=row, transactions=[_txn(d) for d in docs])