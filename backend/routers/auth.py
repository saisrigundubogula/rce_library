"""Registration, login, logout and session introspection. httpOnly cookie sessions."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response

from lib.db import db
from lib.security import (
    clear_session_cookie,
    create_token,
    current_user,
    hash_password,
    set_session_cookie,
    verify_password,
)
from models.models import AuthResponse, LoginRequest, RegisterRequest, UserPublic, new_id, utcnow

router = APIRouter()


def _public(doc: dict) -> UserPublic:
    return UserPublic(
        id=doc["id"],
        full_name=doc["full_name"],
        student_id=doc["student_id"],
        email=doc["email"],
        department=doc["department"],
        year_of_study=doc["year_of_study"],
        role=doc.get("role", "student"),
        created_at=doc.get("created_at") or utcnow(),
    )


@router.post("/auth/register", response_model=AuthResponse, status_code=201)
async def register(body: RegisterRequest, response: Response):
    email = body.email.lower().strip()
    student_ref = body.student_id.strip().upper()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    if await db.users.find_one({"student_id": student_ref}):
        raise HTTPException(status_code=409, detail="This student ID is already registered")

    # Role is NEVER taken from the client: self-registration always creates a student.
    doc = {
        "id": new_id(),
        "full_name": body.full_name.strip(),
        "student_id": student_ref,
        "email": email,
        "department": body.department.strip(),
        "year_of_study": body.year_of_study.strip(),
        "role": "student",
        "password_hash": hash_password(body.password),
        "created_at": utcnow(),
    }
    await db.users.insert_one(doc.copy())
    token = create_token(doc["id"], doc["role"])
    set_session_cookie(response, token)
    return AuthResponse(user=_public(doc))


@router.post("/auth/login", response_model=AuthResponse)
async def login(body: LoginRequest, response: Response):
    identifier = body.identifier.strip()
    query = {"$or": [{"email": identifier.lower()}, {"student_id": identifier.upper()}]}
    doc = await db.users.find_one(query)
    if not doc or not verify_password(body.password, doc.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials. Check your email/student ID and password")
    role = doc.get("role", "student")
    # Checked only after the password is verified, so the tab mismatch never reveals whether an account exists.
    if body.portal == "student" and role in {"admin", "librarian"}:
        raise HTTPException(status_code=403, detail="This is a librarian account. Please use the Librarian login tab")
    if body.portal == "librarian" and role == "student":
        raise HTTPException(status_code=403, detail="This is a student account. Please use the Student login tab")
    if body.portal and role not in {"student", "admin", "librarian"}:
        raise HTTPException(status_code=403, detail="This account does not have access to the selected portal")
    token = create_token(doc["id"], doc.get("role", "student"))
    set_session_cookie(response, token)
    return AuthResponse(user=_public(doc))


@router.post("/auth/logout")
async def logout(response: Response):
    clear_session_cookie(response)
    return {"ok": True}


@router.get("/auth/me", response_model=UserPublic | None)
async def me(user: dict | None = Depends(current_user)):
    # 200 + null for anonymous visitors: "not signed in" is a normal state, not an error.
    return _public(user) if user else None