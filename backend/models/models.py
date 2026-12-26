"""Pydantic v2 models for the RCE Digital Library.

Every response model here is mirrored by a hand-written TS interface in
frontend/src/lib/types.ts — keep the two in sync in the same edit.
"""

import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DocModel(BaseModel):
    """Normalises the naive datetimes motor returns: store/get UTC, serialise with offset."""

    @model_validator(mode="after")
    def _aware_datetimes(self):
        for name in type(self).model_fields:
            value = getattr(self, name)
            if isinstance(value, datetime) and value.tzinfo is None:
                setattr(self, name, value.replace(tzinfo=timezone.utc))
        return self


# --- users / auth -----------------------------------------------------------

class UserPublic(DocModel):
    id: str = Field(default_factory=new_id)
    full_name: str
    student_id: str
    email: str
    department: str
    year_of_study: str
    role: str = "student"
    created_at: datetime = Field(default_factory=utcnow)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    student_id: str = Field(min_length=3, max_length=24)
    email: EmailStr
    department: str = Field(min_length=2, max_length=80)
    year_of_study: str = Field(min_length=1, max_length=20)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=200)  # college email or student ID
    password: str = Field(min_length=1, max_length=128)
    # Which login tab was used. Optional so older clients keep working; when set, the role must match.
    portal: Optional[Literal["student", "librarian"]] = None


class AuthResponse(DocModel):
    user: UserPublic


# --- categories / books -----------------------------------------------------

class CategoryInfo(DocModel):
    slug: str
    name: str
    description: str = ""
    color: str = "#38BDF8"
    book_count: int = 0
    total_copies: int = 0


class Book(DocModel):
    id: str = Field(default_factory=new_id)
    book_code: str = ""
    isbn: str = ""
    title: str
    author: str
    publisher: str = ""
    edition: str = ""
    publication_year: Optional[int] = None
    category: str
    category_name: str = ""
    subject: str = ""
    description: str = ""
    cover_path: Optional[str] = None
    cover_lookup_status: Optional[Literal["available", "unavailable"]] = None
    total_copies: int = 1
    available_copies: int = 1
    shelf_number: str = ""
    rack_number: str = ""
    floor: str = ""
    featured: bool = False
    times_borrowed: int = 0
    created_at: datetime = Field(default_factory=utcnow)


class BookCreate(BaseModel):
    isbn: str = Field(default="", max_length=32)
    title: str = Field(min_length=2, max_length=250)
    author: str = Field(min_length=2, max_length=160)
    publisher: str = Field(default="", max_length=160)
    edition: str = Field(default="", max_length=40)
    publication_year: Optional[int] = Field(default=None, ge=1500, le=2100)
    category: str = Field(min_length=2, max_length=60)
    subject: str = Field(default="", max_length=120)
    description: str = Field(default="", max_length=4000)
    total_copies: int = Field(default=1, ge=1, le=999)
    shelf_number: str = Field(default="", max_length=20)
    rack_number: str = Field(default="", max_length=20)
    floor: str = Field(default="", max_length=40)
    featured: bool = False


class BookUpdate(BaseModel):
    isbn: Optional[str] = Field(default=None, max_length=32)
    title: Optional[str] = Field(default=None, min_length=2, max_length=250)
    author: Optional[str] = Field(default=None, min_length=2, max_length=160)
    publisher: Optional[str] = Field(default=None, max_length=160)
    edition: Optional[str] = Field(default=None, max_length=40)
    publication_year: Optional[int] = Field(default=None, ge=1500, le=2100)
    category: Optional[str] = Field(default=None, min_length=2, max_length=60)
    subject: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, max_length=4000)
    total_copies: Optional[int] = Field(default=None, ge=1, le=999)
    available_copies: Optional[int] = Field(default=None, ge=0, le=999)
    shelf_number: Optional[str] = Field(default=None, max_length=20)
    rack_number: Optional[str] = Field(default=None, max_length=20)
    floor: Optional[str] = Field(default=None, max_length=40)
    featured: Optional[bool] = None


class BookListResponse(DocModel):
    items: list[Book]
    total: int
    page: int
    limit: int


# --- borrowing --------------------------------------------------------------

class BorrowRequestCreate(BaseModel):
    book_id: str
    note: Optional[str] = Field(default=None, max_length=500)


class BorrowRequest(DocModel):
    id: str = Field(default_factory=new_id)
    book_id: str
    book_title: str
    book_code: str = ""
    student_user_id: str
    student_ref: str
    student_name: str
    status: str = "pending"  # pending | approved | rejected
    note: Optional[str] = None
    rejection_reason: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)
    decided_at: Optional[datetime] = None


class RejectBody(BaseModel):
    reason: str = Field(default="", max_length=300)


class BorrowTransaction(DocModel):
    id: str = Field(default_factory=new_id)
    book_id: str
    book_title: str
    book_code: str = ""
    student_user_id: str
    student_ref: str
    student_name: str
    borrow_date: datetime = Field(default_factory=utcnow)
    due_date: datetime
    return_date: Optional[datetime] = None
    status: str = "active"  # active | returned
    renewed: bool = False
    renewal_status: Optional[str] = None  # None | pending | approved | rejected
    renewal_requested_at: Optional[datetime] = None
    renewal_reason: Optional[str] = None


class Notification(DocModel):
    id: str = Field(default_factory=new_id)
    student_user_id: str
    title: str
    body: str = ""
    kind: str = "info"  # info | success | warning
    is_read: bool = False
    created_at: datetime = Field(default_factory=utcnow)


class StudentRow(DocModel):
    id: str
    full_name: str
    student_id: str
    email: str
    department: str
    year_of_study: str
    active_borrows: int = 0
    created_at: datetime


class BookIssue(BaseModel):
    book_id: str = Field(min_length=1, max_length=64)
    student_identifier: str = Field(min_length=3, max_length=200)


class StudentHistory(DocModel):
    student: StudentRow
    transactions: list[BorrowTransaction]


# --- stats ------------------------------------------------------------------

class TrendPoint(DocModel):
    month: str
    borrowed: int
    returned: int


class CategorySlice(DocModel):
    category: str
    name: str
    titles: int
    copies: int


class BookPopularity(DocModel):
    id: str
    title: str
    author: str
    times_borrowed: int
    total_copies: int
    available_copies: int


class RecentActivity(DocModel):
    id: str
    event: str
    title: str
    detail: str
    status: str
    created_at: datetime


class LibraryStats(DocModel):
    total_titles: int
    total_copies: int
    available_copies: int
    borrowed_copies: int
    registered_students: int
    average_rating: float = 0.0
    feedback_count: int = 0
    popular_categories: list[CategoryInfo]


class AdminStats(DocModel):
    total_titles: int
    total_copies: int
    available_copies: int
    borrowed_copies: int
    registered_students: int
    pending_requests: int
    overdue_count: int
    active_loans: int
    average_rating: float
    trend: list[TrendPoint]
    category_distribution: list[CategorySlice]
    available_titles: int
    unavailable_titles: int
    most_borrowed_books: list[BookPopularity]


# --- feedback ---------------------------------------------------------------

class FeedbackCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    category: str = Field(min_length=2, max_length=40)
    message: str = Field(min_length=5, max_length=2000)
    book_suggestion: Optional[str] = Field(default=None, max_length=300)
    name: Optional[str] = Field(default=None, max_length=120)
    email: Optional[EmailStr] = None


class Feedback(DocModel):
    id: str = Field(default_factory=new_id)
    rating: int
    category: str
    message: str
    book_suggestion: Optional[str] = None
    name: Optional[str] = None
    email: Optional[str] = None
    student_ref: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)


class FeedbackList(DocModel):
    items: list[Feedback]
    average_rating: float
    total: int


# --- AI assistant -----------------------------------------------------------

class ReminderRun(DocModel):
    id: str = Field(default_factory=new_id)
    trigger: str  # schedule | manual
    started_at: datetime = Field(default_factory=utcnow)
    finished_at: Optional[datetime] = None
    emails_sent: int = 0
    items: int = 0
    failures: int = 0
    deferred: int = 0
    last_error: Optional[str] = None
    recipients: list[str] = Field(default_factory=list)

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: Optional[str] = None


class ChatSuggestions(BaseModel):
    suggestions: list[str]


# --- reading streaks & badges -----------------------------------------------

class StreakMonth(DocModel):
    month: str  # YYYY-MM
    label: str  # e.g. "Jul"
    count: int


class Badge(DocModel):
    id: str
    name: str
    description: str
    earned: bool
    progress: int
    target: int


class Achievements(DocModel):
    current_streak: int
    best_streak: int
    streak_active_this_month: bool
    total_borrowed: int
    months: list[StreakMonth]
    badges: list[Badge]


class DepartmentStanding(DocModel):
    rank: int
    department: str
    students: int
    active_readers: int  # borrowed at least once this month
    books_this_month: int
    avg_streak: float
    top_streak: int
    is_mine: bool = False


class Leaderboard(DocModel):
    month_label: str
    departments: list[DepartmentStanding]
    my_department: Optional[str] = None
    my_streak: int = 0
    my_rank_in_department: Optional[int] = None
    department_size: int = 0

# ---- Password reset ----
class ForgotPasswordRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=200)  # college email or student ID


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=6, max_length=128)


class ResetTokenStatus(BaseModel):
    valid: bool
    email_hint: Optional[str] = None  # masked, e.g. "an****@rce.edu.in"


class MessageResponse(BaseModel):
    ok: bool = True
    message: str
