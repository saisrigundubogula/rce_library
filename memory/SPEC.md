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

## Known pending items
- User's own Supabase keys not provided → app runs on MongoDB; migration kit documented.
- User's own Gemini key not yet saved → assistant runs on the platform universal key until
  GEMINI_API_KEY is added via the secrets card.