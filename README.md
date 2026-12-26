# RCE Digital Library

> **Discover Knowledge. Explore Possibilities.**
> A smart academic library and knowledge-management platform for **Ramachandra College of Engineering**:
> a live book catalogue, a real borrowing workflow, separate student and librarian portals, and an
> AI assistant that answers only from the actual inventory.

---

## Highlights

| Area | What it does |
|---|---|
| **Smart discovery** | Search by title, author, ISBN, subject, category or shelf number. Filter by department and live availability, sort the results and page through them. |
| **Book records** | Book ID, ISBN, publisher, edition, year, description, cover, total and available copies, plus an exact **floor · rack · shelf** locator. |
| **Student portal** | Registration and login, profile, current loans with due-date countdown and overdue fines (₹5/day), borrowing requests, history and notifications. |
| **Librarian console** | KPIs, circulation-trend and inventory charts, an approval queue, return logging, book add/edit/delete with cover upload, the student directory and feedback review. |
| **Borrowing engine** | All checks run on the server: no borrowing unavailable books, inventory can't go negative, no duplicate requests or loans, a limit of 3 loans per student, and approvals/returns restricted to librarians. |
| **RCE Knowledge Assistant** | A streaming AI chat. Every question first queries the live catalogue, and the model may only cite records it was given, so it doesn't invent shelves or counts. |
| **Feedback** | Star ratings, five topics and new-book suggestions. Librarians review everything in the console. |

## Tech stack

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, shadcn/ui (Base UI), TanStack Query, Recharts
- **Backend:** FastAPI (async), Pydantic v2, motor (MongoDB), bcrypt plus JWT in an httpOnly cookie
- **AI:** Gemini (`gemini-3.8-flash`) through `emergentintegrations`, server-side only, streamed over SSE
- **Storage:** Emergent Object Storage for book covers
- **Database:** MongoDB today. A complete **Supabase / PostgreSQL migration kit** is in [`docs/supabase_schema.sql`](./supabase_schema.sql).

```
backend/
  server.py            FastAPI app; every route is mounted on api_router under /api
  lib/security.py      password hashing, session cookie, require_user / require_admin
  lib/db.py            Mongo handle + all indexes
  models/models.py     Pydantic request/response models
  routers/             auth · books · categories · circulation · stats · feedback · assistant
  storage.py           cover-image object storage client
  seed.py              idempotent demo data (38 real engineering titles)
frontend/src/
  lib/api.ts           typed fetch layer + SSE stream reader (relative /api paths)
  lib/types.ts         TS mirrors of every Pydantic model
  lib/session.ts       login / register / logout + cache isolation
  components/          layout, books, assistant, guards
  pages/               Home · Discover · BookDetail · Categories · About · Feedback ·
                       Login · Register · Dashboard · Admin · NotFound
docs/
  supabase_schema.sql  Postgres schema with FKs, constraints, indexes, RLS, atomic functions
```

## Environment variables

Never commit real values. `.env` files are git-ignored.

**`backend/.env`**

| Variable | Required | Description |
|---|---|---|
| `MONGO_URL` | yes | MongoDB connection string, e.g. a MongoDB Atlas URI |
| `DB_NAME` | yes | Database name, e.g. `rce_library` |
| `CORS_ORIGINS` | yes | Comma-separated allowed origins, e.g. `https://library.example.com` |
| `SESSION_SECRET` | yes | At least 32 random characters used to sign session cookies. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `APP_PUBLIC_URL` | password-reset links | Trusted frontend origin; use localhost over HTTP locally and HTTPS in production |
| `GEMINI_API_KEY` | optional | Google AI Studio key for the server-side Knowledge Assistant |
| `EMERGENT_LLM_KEY` | optional | Server-side platform fallback when `GEMINI_API_KEY` is not set |
| `EMERGENT_EMAIL_KEY` | password reset/reminders | Server-side credential for the Emergent email integration; never expose it in the browser |
| `INTEGRATION_PROXY_URL` | optional | Override the default Emergent integration endpoint |
| `WEBHOOK_CRON_SECRET` | scheduled reminders | Bearer secret checked by `POST /api/cron/reminders`; it authorizes the scheduler, not email delivery |
| `EMERGENT_STORAGE_KEY` | optional | Enables remote cover storage; otherwise uploads use local disk |
| `LOCAL_STORAGE_DIR` | optional | Local cover-upload directory (defaults to `backend/uploads`; not durable on ephemeral hosts) |
| `APP_TZ` | optional | Time zone for due-date/reminder calculations, e.g. `Asia/Kolkata` |
| `SEED_LIBRARIAN_PASSWORD`, `SEED_STUDENT_PASSWORD` | optional | Local-only demo account passwords consumed by `seed.py` |

The frontend needs **no** environment variables. It calls relative `/api/...` paths, so no API key ever reaches the browser.

## Local setup

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then fill in the values above
python seed.py                  # idempotent demo data
uvicorn server:app --reload --port 8001

# 2. Frontend (new terminal)
cd frontend
yarn install
yarn dev                        # http://localhost:3000, proxies /api to :8001
```

### Optional demo accounts

The seed script creates demo login accounts only when `SEED_LIBRARIAN_PASSWORD`
and/or `SEED_STUDENT_PASSWORD` are set in `backend/.env`. Choose strong,
local-only values; they are never stored in source code or shown on the login page.
With either value unset, seed data is created without creating that role's demo
accounts. Public registration continues to create student accounts only.
If demo accounts were seeded previously, rotate their passwords before exposing
the system outside your local machine.

## AI assistant setup

1. Create a key at <https://aistudio.google.com/app/apikey>.
2. Set `GEMINI_API_KEY` in the backend environment. Never put it in frontend code.
3. Restart the backend. On every question, the assistant:
   - extracts keywords from the question,
   - queries the live `books` collection (title, author, ISBN, description, category, book code),
   - injects the matching rows, with copies and floor/rack/shelf, into the prompt,
   - is told by the system prompt to cite only those rows and never invent records.

## Supabase migration (optional)

The running app uses MongoDB. To move to Supabase/PostgreSQL:

1. Create a Supabase project, then open **SQL Editor** and run [`docs/supabase_schema.sql`](./supabase_schema.sql).
2. It creates `profiles`, `categories`, `books`, `borrowing_requests`, `borrow_transactions`,
   `feedback` and `chatbot_conversations`, with foreign keys, CHECK constraints, partial unique
   indexes (no duplicate pending requests or active loans), **Row Level Security**, and
   `SECURITY DEFINER` functions (`approve_request`, `reject_request`, `record_return`). Those functions
   lock the book row and verify the caller is an admin, so inventory can only change on the server.
3. Promote your first librarian after they sign up:
   `update profiles set role = 'admin' where email = '...';`
4. Point the backend at Supabase with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key
   stays server-side only.

## Deployment

**Emergent (one click):** use **Deploy** in the Emergent workspace. The backend, frontend, database,
AI key and storage are provisioned for you, and you get a public URL for your resume.

**Self-hosted:**

| Part | Suggested host | Notes |
|---|---|---|
| Database | MongoDB Atlas (free tier) | Copy the URI into `MONGO_URL` |
| Backend | Render / Railway / Fly.io | Start command: `uvicorn server:app --host 0.0.0.0 --port $PORT`; set every backend env var |
| Frontend | Vercel / Netlify | Build with `yarn build`, publish `dist/`, and add a rewrite from `/api/*` to your backend URL so cookies stay same-origin |

Production checklist: use a unique `SESSION_SECRET`, restrict `CORS_ORIGINS`, set `APP_PUBLIC_URL`, serve over HTTPS, change the demo
passwords, and run `python seed.py` once against the new database.

## Security notes

- Passwords are hashed with bcrypt. Sessions are signed JWTs in an **httpOnly, SameSite=Lax** cookie, never `localStorage`.
- Self-registration always creates a `student`. Roles are read from the database on every request, so a client can't make itself an admin.
- Students can only read their own requests, loans and notifications. Every inventory change is an admin-only server operation with an atomic guard.
- Every request body is validated by Pydantic. Malformed input gets a `422` before any handler runs.
- AI keys and the storage key live only in the backend environment.

---

© Ramachandra College of Engineering. Built as a full-stack software-engineering portfolio project.
