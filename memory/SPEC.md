# RCE Digital Library — living spec

## What it is
College digital library platform for Ramachandra College of Engineering (RCE), Eluru.
Tagline: "Discover Knowledge. Explore Possibilities." LIGHT brand theme sampled from the official
RCE logo: cream ground #FBF5EC, charcoal #2B2A28/#3A3A3A, burnt orange (primary #B5620F, brand
#D47F1E), gear blue #1B8BC7, AUTONOMOUS red #C8102E. Lora serif headings, Plus Jakarta Sans body,
JetBrains Mono for numbers/ids. Book covers without uploads render as charcoal "bound book" art.

## Brand assets
- Official logo + library photo were uploaded by the user and made PUBLIC asset URLs; they live in
  `frontend/src/lib/brand.ts` (BRAND.logo, BRAND.library). Do NOT copy them into public/.
- Header/footer show the logo in a square frame with a proportional object-cover zoom (no distortion).
- library photo = hero + login backdrop under a ~85–98% cream scrim, and the About-teaser image.

## Stack reality
- FastAPI + MongoDB (motor) backend on :8001, Vite + React 19 + TS + Tailwind v4 + shadcn/ui on :3000 (/api proxied).
- The user asked for Supabase/PostgreSQL; Supabase cannot run in this pod, so the working app is on
  MongoDB. A Supabase schema + migration kit lives in `docs/supabase_schema.sql` and is documented in
  `docs/PROJECT_README.md`.
- AI assistant: server-side streaming SSE on `POST /api/assistant/chat`, model gemini-3.8-flash via
  emergentintegrations LlmChat. Key precedence: `GEMINI_API_KEY` (user's own) → `EMERGENT_LLM_KEY`
  (platform universal key). Every answer is grounded by injecting live catalogue rows into the prompt
  context; the model is instructed never to invent records.
- Book cover uploads go to Emergent Object Storage (`backend/storage.py`, APP_NAME rce-digital-library);
  covers are served publicly via `GET /api/files/covers/{path}` only if a book references the path.
- Books without an uploaded cover render a category-tinted typographic cover (CSS, no stock photos).

## Auth & roles
- Cookie-session auth: httpOnly cookie `rce_session` (JWT, HS256, 7d). `lib/security.py` owns hashing
  (bcrypt/passlib), tokens, and `require_user` / `require_admin` dependencies.
- Self-registration ALWAYS creates role="student" (never client-settable). Admin is seeded.
- Sessions flow through `frontend/src/lib/session.ts` (useMe / beginSession / endSession — endSession
  clears the react-query cache and hard-navigates).
- Demo credentials (also in memory/test_credentials.md):
  - Librarian/admin: librarian@rce.edu.in / Librarian@123
  - Student (Ananya Sharma, CSE 3rd yr): 22RCE0512 or ananya.sharma@rce.edu.in / Student@123
  - Student 2 (Rohit Verma, ECE 4th yr): 21RCE0347 or rohit.verma@rce.edu.in / Student@123

## Data model (Mongo collections)
- users(id uniq, email uniq, student_id uniq, role) · categories(slug uniq, name, color, description)
- books(id uniq, book_code, isbn, title, author, publisher, edition, publication_year, category,
  category_name, description, cover_path, total_copies, available_copies, shelf_number, rack_number,
  floor, featured, times_borrowed, created_at)
- borrow_requests(id, book_id, student_user_id, status pending|approved|rejected, note, rejection_reason,
  created_at, decided_at) · borrow_transactions(id, book_id, student_user_id, borrow_date, due_date,
  return_date, status active|returned) · notifications(student_user_id, kind, is_read)
- feedback(rating 1-5, category, message, book_suggestion, name, email, student_ref)
- chatbot_conversations(session_id, role, content, created_at)
- INDEXES all declared in backend/lib/db.py INDEXES; ids are uuid4 strings; datetimes stored aware UTC,
  normalised on read by models.DocModel (motor returns naive).

## Borrowing workflow (server-enforced)
1. Student requests a book (POST /api/borrow-requests). Guards: book exists, available>0, no duplicate
   pending request, no active loan of same book, <3 active loans.
2. Librarian approves (POST /api/borrow-requests/{id}/approve) — guarded find_one_and_update decrements
   available_copies only when available>0 (no negative inventory), creates transaction, due = +14 days,
   notifies student. Reject records a reason + notification.
3. Librarian records returns (POST /api/transactions/{id}/return) — sets return_date, increments
   available_copies, notifies student. Approval/return are admin-only (role read from DB).

## Pages (all routed in App.tsx under a Layout with header/footer + floating assistant)
/ (hero + live stats + featured/recent + categories + how-it-works) · /discover (search + filters +
pagination) · /books/:id (detail, shelf locator, request dialog) · /categories · /about · /feedback
(star rating) · /login · /register · /dashboard (student: profile, active loans, requests, history,
notifications) · /admin (KPIs, recharts trend + category charts, approval queue, returns, inventory CRUD
+ cover upload, students, feedback) · * → NotFound.

## Seed
`cd /app/backend && python seed.py` — idempotent (insert-only when collections are empty; users are
upserted with $setOnInsert). 38 real engineering titles, 6 categories, 39 historical transactions
(6-month analytics trend), 3 active loans (1 overdue), 2 pending requests, 5 feedback entries, sample
notifications. Never drops anything.

## Real book covers
- `backend/fetch_covers.py` (idempotent; `--force` refetches) pulls covers from Open Library: by ISBN,
  then fielded title+author search, then free-text search. Images are uploaded to Emergent Object
  Storage and referenced by `books.cover_path` → served by `/api/files/covers/{path}` (no hotlinking).
- 31/38 seeded titles have real covers; 7 Indian-edition titles have no open cover anywhere and keep the
  charcoal typographic cover. Google Books was tried but its anonymous quota is exhausted (429).

## Due-date reminder emails (Emergent managed email, Resend)
- `backend/emailer.py` + `backend/email_guard.py` (verbatim from the email skill; `_assert_safe_email`
  on every send). From name "RCE Digital Library"; no reply-to yet.
- `backend/routers/reminders.py`: `run_reminders()` finds active loans due within 2 days (`due_soon`)
  or past due (`overdue`); each (txn, kind) is emailed ONCE (unique index on reminder_log). One email per
  student per run, max 8 emails/run (provider ~10 per 10 min), extras `deferred` to the next run.
  Each send also creates an in-app notification. Seeded demo users (`demo: true`, fictional
  @rce.edu.in addresses) are redirected to delivered@resend.dev.
- Schedule: `.emergent/crons.yml` → `due-reminders`, `30 3-14 * * *` UTC (hourly 09:00–20:00 IST),
  POST {{BASE_URL}}/api/cron/reminders with bearer WEBHOOK_CRON_SECRET (backend/.env). Endpoint acks
  202 immediately (BackgroundTasks), dedupes on X-Webhook-Id in cron_runs (unique).
- Librarian: Admin → "Reminders" tab: "Send due reminders now" (POST /api/admin/reminders/run, admin
  only, 60s cooldown → 429) and recent runs (GET /api/admin/reminders).

## One-click renewals
- Loan fields: `renewed`, `renewal_status` (null|pending|approved|rejected), `renewal_requested_at`,
  `renewal_reason`. One renewal request per loan, only before the due date (overdue → 409).
- Student: POST /api/my/transactions/{id}/renew (ownership in the filter → 404 for others' loans;
  guarded update blocks double-click duplicates). Dashboard "Books with me" → Renewal column.
- Librarian: GET /api/renewals; POST /api/transactions/{id}/renewal/approve (+14 days on the CURRENT due
  date, marks the old due_soon reminder log entry `due_soon_superseded` so a fresh reminder can go out)
  and /renewal/reject (reason default "Another student is waiting for this book"). Both notify the
  student. Shown at the top of Admin → Approval queue (tab count includes renewals).

## Reading streaks & badges
- GET /api/my/achievements (student's own data only): streak = consecutive months (APP_TZ,
  default Asia/Kolkata) with ≥1 borrow; stays alive through the current month until it ends without a
  borrow. Returns last 6 months of counts + 6 badges with progress: First Chapter (1), Bookworm (10),
  Scholar (25), Explorer (5 departments), On-Time Reader (15 on-time returns), Half-Year Hero (6-month
  streak). Rendered by components/dashboard/ReadingStreak.tsx on the student dashboard.
- Demo student Ananya: 6-month streak, 5/6 badges (Scholar 21/25 in progress).

## Department leaderboard
- GET /api/leaderboard (any signed-in user): per-department aggregates ONLY — students, active readers
  this month, books this month, average current streak, top streak. Ranked by avg streak, then books
  this month. The caller additionally gets their own rank within their department. No other student's
  name/id/email is ever returned (privacy-checked). Rendered by
  components/dashboard/DepartmentLeaderboard.tsx below the streak section.
- seed.py `seed_leaderboard_students()` adds 9 demo students (demo: true, password Student@123) across
  6 departments with RETURNED-only history (inventory untouched); idempotent.

## Known pending items
- User's own Supabase keys not provided → app runs on MongoDB; migration kit documented.
- User's own Gemini key not yet saved → assistant runs on the platform universal key until
  GEMINI_API_KEY is added via the secrets card.
## Login tabs (Student / Librarian)
- /login shows two tabs; `/login?as=librarian` opens the Librarian tab (footer "Librarian Login" link and the
  admin route guard both use it). The tab sends `portal: "student" | "librarian"` to POST /api/auth/login.
- Backend checks the role AFTER password verification: a librarian on the Student tab (or a student on the
  Librarian tab) gets 403 with a "please use the X tab" message; wrong password stays a generic 401.
  `portal` is optional, so a call without it still signs in by role (back-compat).

## Forgot password (students only)
- /forgot-password → POST /api/auth/forgot-password {identifier}: ALWAYS the same generic 200 message (no account
  enumeration). Only role=student gets a link; librarians are told to contact IT. 60 s cooldown per student.
- Token: secrets.token_urlsafe(32), only its SHA-256 stored in `password_resets` {id,user_id,token_hash,created_at,
  expires_at(+30 min),used_at}. Emailed via Emergent managed email (demo:true accounts → delivered@resend.dev).
- Link host: APP_PUBLIC_URL env if set (needed for a custom domain), else forwarded host only if it ends with an
  Emergent domain; otherwise 503. Never trusts an arbitrary Host header.
- /reset-password?token= → GET /api/auth/reset-password/check (valid + masked email) and
  POST /api/auth/reset-password {token,password>=6}: atomically burns the token, sets new hash, burns all other open
  links for that student. Reuse/expired → 400.
## Header
- Signed-out header shows "Librarian" (→ /login?as=librarian) beside "Student Login"; mobile menu has both.
