"""Student password reset by emailed, single-use, 30-minute link.

Security notes:
- forgot-password always answers with the same message, so it never reveals whether an account exists.
- Only a SHA-256 hash of the token is stored; the raw token lives only in the emailed link.
- One reset email per student per minute; using a link burns it and every other open link for that student.
- The link host comes from an allowlist (APP_PUBLIC_URL or the Emergent preview/deploy domains), never a raw Host header.
"""

import hashlib
import logging
import os
import secrets
from datetime import timedelta
from html import escape
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Request

from emailer import EMAIL_FROM_NAME, send_email
from lib.dates import as_utc
from lib.db import db
from lib.security import hash_password
from models.models import (
    ForgotPasswordRequest,
    MessageResponse,
    ResetPasswordRequest,
    ResetTokenStatus,
    new_id,
    utcnow,
)

router = APIRouter()
logger = logging.getLogger(__name__)

TOKEN_TTL = timedelta(minutes=30)
RESEND_COOLDOWN = timedelta(seconds=60)
DEMO_INBOX = "delivered@resend.dev"  # seeded demo accounts use fictional addresses
TRUSTED_HOST_SUFFIXES = (".emergentagent.com", ".emergent.host", ".emergent.sh")
GENERIC_MSG = (
    "If a student account matches those details, a reset link is on its way to the college email on file. "
    "It expires in 30 minutes."
)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _public_base(request: Request) -> str | None:
    configured = (os.environ.get("APP_PUBLIC_URL") or "").strip().rstrip("/")
    if configured:
        parsed = urlparse(configured)
        if parsed.scheme == "https" and parsed.netloc:
            return configured
        if parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1"):
            return configured
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    host = host.split(":")[0].lower()
    if host and any(host.endswith(s) for s in TRUSTED_HOST_SUFFIXES):
        return f"https://{host}"
    return None


def _mask(email: str) -> str:
    local, _, domain = email.partition("@")
    return f"{local[:2]}{'*' * max(len(local) - 2, 2)}@{domain}"


def _email_html(name: str, link: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF5EC;padding:24px 0">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" '
        'style="max-width:560px;background:#FFFFFF;border:1px solid #EADCC8;border-radius:12px;font-family:Arial,Helvetica,sans-serif">'
        '<tr><td style="padding:20px 28px;border-bottom:3px solid #D47F1E">'
        '<div style="font-size:18px;font-weight:bold;color:#2B2A28;letter-spacing:0.5px">RCE DIGITAL LIBRARY</div>'
        '<div style="font-size:11px;color:#B5620F;letter-spacing:1.5px;text-transform:uppercase">Ramachandra College of Engineering</div>'
        '</td></tr><tr><td style="padding:24px 28px">'
        f'<p style="margin:0 0 12px;font-size:15px;color:#2B2A28">Hi {escape(name)},</p>'
        '<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3A3A3A">We received a request to reset the '
        'password for your library account. Use the button below to choose a new one. The link works once and '
        'expires in 30 minutes.</p>'
        f'<p style="margin:22px 0"><a href="{escape(link)}" style="display:inline-block;background:#B5620F;color:#FFFFFF;'
        'text-decoration:none;font-weight:bold;font-size:14px;padding:11px 20px;border-radius:8px">Choose a new password</a></p>'
        '<p style="margin:0;font-size:13px;line-height:1.6;color:#6B6259">Didn&#39;t ask for this? You can ignore this '
        'email; your current password keeps working.</p>'
        '</td></tr><tr><td style="padding:16px 28px;border-top:1px solid #EADCC8;font-size:11px;color:#6B6259;line-height:1.5">'
        f'Sent by {escape(EMAIL_FROM_NAME)}, Ramachandra College of Engineering, Eluru. '
        'Library staff will never ask for your password.</td></tr></table></td></tr></table>'
    )


async def _active_reset(token: str) -> dict | None:
    doc = await db.password_resets.find_one({"token_hash": _hash(token), "used_at": None})
    if not doc or as_utc(doc["expires_at"]) <= utcnow():
        return None
    return doc


@router.post("/auth/forgot-password", response_model=MessageResponse)
async def forgot_password(body: ForgotPasswordRequest, request: Request):
    ident = body.identifier.strip()
    user = await db.users.find_one(
        {"$or": [{"email": ident.lower()}, {"student_id": ident.upper()}], "role": "student"}
    )
    if not user:
        return MessageResponse(message=GENERIC_MSG)

    now = utcnow()
    recent = await db.password_resets.find_one(
        {"user_id": user["id"], "created_at": {"$gt": now - RESEND_COOLDOWN}}
    )
    if recent:  # silently throttle; same answer as success
        return MessageResponse(message=GENERIC_MSG)

    base = _public_base(request)
    if not base:
        logger.error("Password reset: no trusted public URL for host; set APP_PUBLIC_URL")
        raise HTTPException(503, "Password reset is not available right now. Please contact the library desk")

    token = secrets.token_urlsafe(32)
    reset_id = new_id()
    await db.password_resets.insert_one({
        "id": reset_id,
        "user_id": user["id"],
        "token_hash": _hash(token),
        "created_at": now,
        "expires_at": now + TOKEN_TTL,
        "used_at": None,
        "to_demo_inbox": bool(user.get("demo")),
    })
    to = DEMO_INBOX if user.get("demo") else user["email"]
    try:
        await send_email(
            to=[to],
            subject="Reset your RCE Digital Library password",
            html=_email_html(user["full_name"], f"{base}/reset-password?token={token}"),
            idempotency_key=f"pwreset-{reset_id}",
        )
    except HTTPException as e:
        # Keep the response generic; the student can retry after the cooldown.
        logger.warning("Password reset email not sent for user %s: %s", user["id"], e.detail)
    return MessageResponse(message=GENERIC_MSG)


@router.get("/auth/reset-password/check", response_model=ResetTokenStatus)
async def check_reset_token(token: str):
    doc = await _active_reset(token) if 20 <= len(token) <= 200 else None
    if not doc:
        return ResetTokenStatus(valid=False)
    user = await db.users.find_one({"id": doc["user_id"]}, {"email": 1})
    return ResetTokenStatus(valid=True, email_hint=_mask(user["email"]) if user else None)


@router.post("/auth/reset-password", response_model=MessageResponse)
async def reset_password(body: ResetPasswordRequest):
    doc = await _active_reset(body.token)
    if not doc:
        raise HTTPException(400, "This reset link is invalid or has expired. Please request a new one")
    now = utcnow()
    # Burn the token first (atomic on used_at=None) so a double-submit can't use it twice.
    burned = await db.password_resets.update_one({"id": doc["id"], "used_at": None}, {"$set": {"used_at": now}})
    if burned.modified_count != 1:
        raise HTTPException(400, "This reset link has already been used. Please request a new one")
    await db.users.update_one(
        {"id": doc["user_id"], "role": "student"},
        {"$set": {"password_hash": hash_password(body.password), "password_changed_at": now}},
    )
    # Any other open links for this student stop working too.
    await db.password_resets.update_many({"user_id": doc["user_id"], "used_at": None}, {"$set": {"used_at": now}})
    return MessageResponse(message="Your password has been updated. You can sign in with it now")
