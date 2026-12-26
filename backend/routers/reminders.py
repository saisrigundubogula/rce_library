"""Due-date reminder emails: 'due in ≤2 days' and 'overdue', each sent once per loan.

Triggered by the platform cron (POST /api/cron/reminders, bearer WEBHOOK_CRON_SECRET) and by a
librarian's "Send reminders now" button (POST /api/admin/reminders/run). Recipients always come
from server-side records (the borrower's registered email) and bodies from the template below (G4).
"""

import hmac
import logging
import os
from collections import defaultdict
from datetime import timedelta
from html import escape
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from emailer import EMAIL_FROM_NAME, send_email
from lib.dates import as_utc
from lib.db import db
from lib.security import require_librarian
from models.models import Notification, ReminderRun, new_id, utcnow

router = APIRouter()
logger = logging.getLogger(__name__)

DUE_SOON_WINDOW = timedelta(days=2)
MAX_EMAILS_PER_RUN = 8  # provider allows ~10 sends / 10 min per app; leftovers go next run
FINE_PER_DAY = 5
DEMO_INBOX = "delivered@resend.dev"  # seeded demo accounts use fictional addresses


def _tz() -> ZoneInfo:
    return ZoneInfo(os.environ.get("APP_TZ") or "Asia/Kolkata")


def _app_link(request: Request) -> str:
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    host = host.split(":")[0] or "localhost"
    return f"https://{host}/dashboard"


def _email_html(student: dict, items: list[dict], link: str) -> str:
    rows = []
    for it in items:
        due_local = as_utc(it["due_date"]).astimezone(_tz()).strftime("%d %b %Y")
        if it["kind"] == "overdue":
            status = (f'<span style="color:#C8102E;font-weight:bold">Overdue by {it["days"]} day'
                      f'{"s" if it["days"] != 1 else ""} &middot; fine so far &#8377;{it["days"] * FINE_PER_DAY}</span>')
        else:
            when = "today" if it["days"] == 0 else f'in {it["days"]} day{"s" if it["days"] != 1 else ""}'
            status = f'<span style="color:#B5620F;font-weight:bold">Due {when}</span>'
        rows.append(
            '<tr><td style="padding:12px 0;border-bottom:1px solid #EADCC8">'
            f'<div style="font-size:15px;font-weight:bold;color:#2B2A28">{escape(it["book_title"])}</div>'
            f'<div style="font-size:12px;color:#6B6259;font-family:monospace">{escape(it["book_code"])} &middot; due {escape(due_local)}</div>'
            f'<div style="font-size:13px;margin-top:4px">{status}</div></td></tr>'
        )
    has_overdue = any(it["kind"] == "overdue" for it in items)
    intro = (
        "One or more of your borrowed books is past its due date. Please return it to the circulation desk "
        f"as soon as you can &mdash; a fine of &#8377;{FINE_PER_DAY} per day applies."
        if has_overdue
        else "A friendly reminder that the following book is due back soon. Need more time? Ask the librarian "
        "for a one-time renewal before the due date."
    )
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF5EC;padding:24px 0">'
        '<tr><td align="center"><table role="presentation" width="560" cellpadding="0" cellspacing="0" '
        'style="max-width:560px;background:#FFFFFF;border:1px solid #EADCC8;border-radius:12px;font-family:Arial,Helvetica,sans-serif">'
        '<tr><td style="padding:20px 28px;border-bottom:3px solid #D47F1E">'
        '<div style="font-size:18px;font-weight:bold;color:#2B2A28;letter-spacing:0.5px">RCE DIGITAL LIBRARY</div>'
        '<div style="font-size:11px;color:#B5620F;letter-spacing:1.5px;text-transform:uppercase">Ramachandra College of Engineering</div>'
        '</td></tr><tr><td style="padding:24px 28px">'
        f'<p style="margin:0 0 12px;font-size:15px;color:#2B2A28">Hi {escape(student["full_name"])},</p>'
        f'<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3A3A3A">{intro}</p>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{"".join(rows)}</table>'
        f'<p style="margin:22px 0 0"><a href="{escape(link)}" style="display:inline-block;background:#B5620F;color:#FFFFFF;'
        'text-decoration:none;font-weight:bold;font-size:14px;padding:11px 20px;border-radius:8px">Open My Library</a></p>'
        '</td></tr><tr><td style="padding:16px 28px;border-top:1px solid #EADCC8;font-size:11px;color:#6B6259;line-height:1.5">'
        f'Sent by {escape(EMAIL_FROM_NAME)}, Ramachandra College of Engineering, Eluru. You receive this because you have '
        'books on loan. We never ask for your password by email.</td></tr></table></td></tr></table>'
    )


async def run_reminders(trigger: str, link: str) -> ReminderRun:
    now = utcnow()
    run = ReminderRun(trigger=trigger, started_at=now)
    pending: dict[str, list[dict]] = defaultdict(list)

    async for t in db.borrow_transactions.find({"status": "active"}, {"_id": 0}):
        due = as_utc(t["due_date"])
        if due < now:
            kind, days = "overdue", (now.date() - due.date()).days or 1
        elif due - now <= DUE_SOON_WINDOW:
            kind, days = "due_soon", (due.date() - now.date()).days
        else:
            continue
        if await db.reminder_log.find_one({"txn_id": t["id"], "kind": kind}):
            continue  # already reminded for this loan + stage
        pending[t["student_user_id"]].append({**t, "kind": kind, "days": days})

    for student_id, items in pending.items():
        if run.emails_sent >= MAX_EMAILS_PER_RUN:
            run.deferred += 1
            continue
        student = await db.users.find_one({"id": student_id}, {"_id": 0})
        if not student:
            continue
        to = DEMO_INBOX if student.get("demo") else student["email"]
        has_overdue = any(i["kind"] == "overdue" for i in items)
        subject = (f"Overdue: please return your library book{'s' if len(items) > 1 else ''}"
                   if has_overdue else f"Reminder: library book{'s' if len(items) > 1 else ''} due soon")
        key = "rem-" + student_id + "-" + "-".join(sorted(f"{i['id'][:8]}{i['kind']}" for i in items))
        try:
            await send_email(to=[to], subject=subject, html=_email_html(student, items, link), idempotency_key=key)
        except HTTPException as exc:
            run.failures += 1
            run.last_error = exc.detail
            if exc.status_code == 503:  # billing/config state — stop, don't hammer
                break
            continue
        for it in items:
            try:
                await db.reminder_log.insert_one(
                    {"txn_id": it["id"], "kind": it["kind"], "student_user_id": student_id, "sent_at": utcnow(), "to_demo_inbox": bool(student.get("demo"))}
                )
            except DuplicateKeyError:
                pass  # a concurrent run already recorded it
        await db.notifications.insert_one(
            Notification(
                student_user_id=student_id,
                title="Overdue notice emailed" if has_overdue else "Due-date reminder emailed",
                body=f"We emailed you about: {', '.join(i['book_title'] for i in items)}.",
                kind="warning" if has_overdue else "info",
            ).model_dump()
        )
        run.emails_sent += 1
        run.items += len(items)
        run.recipients.append(student["full_name"])

    run.finished_at = utcnow()
    await db.reminder_runs.insert_one(run.model_dump())
    return run


# --- cron webhook -----------------------------------------------------------

@router.post("/cron/reminders", status_code=202)
async def cron_reminders(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET") or ""
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token.encode(), secret.encode()):
        raise HTTPException(401, "Unauthorized")
    try:
        envelope = await request.json()
    except ValueError:
        raise HTTPException(400, "Invalid body")
    if not isinstance(envelope, dict):
        raise HTTPException(400, "Invalid body")
    run_id = request.headers.get("x-webhook-id") or envelope.get("run_id") or new_id()
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "schedule": envelope.get("schedule_id"), "received_at": utcnow()})
    except DuplicateKeyError:
        return {"status": "duplicate", "run_id": run_id}
    background.add_task(run_reminders, "schedule", _app_link(request))
    return {"status": "accepted", "run_id": run_id}


# --- librarian controls -----------------------------------------------------

@router.post("/admin/reminders/run", response_model=ReminderRun)
async def run_now(request: Request, admin: dict = Depends(require_librarian)):
    last = await db.reminder_runs.find_one({"trigger": "manual"}, sort=[("started_at", -1)])
    if last and utcnow() - as_utc(last["started_at"]) < timedelta(seconds=60):
        raise HTTPException(429, "Reminders were just sent — please wait a minute before running again")
    return await run_reminders("manual", _app_link(request))


@router.get("/admin/reminders", response_model=list[ReminderRun])
async def recent_runs(admin: dict = Depends(require_librarian)):
    docs = await db.reminder_runs.find({}, {"_id": 0}).sort("started_at", -1).to_list(10)
    return [ReminderRun(**d) for d in docs]