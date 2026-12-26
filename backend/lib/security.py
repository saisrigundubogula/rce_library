"""Password hashing, JWT session cookies and FastAPI auth dependencies."""

import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request, Response
from passlib.context import CryptContext

from lib.db import db

pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
SESSION_COOKIE = "rce_session"
SESSION_TTL_DAYS = 7


def _secret() -> str:
    secret = (os.environ.get("SESSION_SECRET") or "").strip()
    if len(secret) < 32:
        raise RuntimeError("SESSION_SECRET must be configured with at least 32 characters")
    return secret


def hash_password(password: str) -> str:
    return pwd_ctx.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return pwd_ctx.verify(password, hashed)
    except Exception:
        return False


def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=SESSION_TTL_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, _secret(), algorithm="HS256")


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        httponly=True,
        samesite="lax",
        max_age=SESSION_TTL_DAYS * 24 * 3600,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")


async def current_user(request: Request) -> dict | None:
    """Resolve the signed-in user from the session cookie, or None."""
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    try:
        payload = jwt.decode(token, _secret(), algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    user = await db.users.find_one({"id": payload.get("sub")})
    return user


async def require_user(user: dict | None = Depends(current_user)) -> dict:
    if not user:
        raise HTTPException(status_code=401, detail="Please sign in to continue")
    return user


async def require_admin(user: dict = Depends(require_user)) -> dict:
    # Role is read from the database document, never from the token alone, so a
    # stale token can never keep admin rights after a role change.
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


async def require_librarian(user: dict = Depends(require_user)) -> dict:
    if user.get("role") not in {"admin", "librarian"}:
        raise HTTPException(status_code=403, detail="Librarian access required")
    return user