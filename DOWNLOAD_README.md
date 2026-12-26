# RCE Digital Library: full project export

| Folder | What it is |
|---|---|
| backend/ | FastAPI server (all routes, models, seed.py, emails, reminders, password reset) |
| frontend/ | React + TypeScript + Tailwind website |
| docs/ | PROJECT_README.md (setup), supabase_schema.sql |
| memory/ | SPEC.md (how the app works), test_credentials.md (demo logins) |
| .emergent/crons.yml | Daily due-date reminder schedule |
| assets/covers/ | 31 book cover photos + manifest.json (which book each belongs to) |
| assets/brand/ | RCE logo and library photo |
| database/ | Every MongoDB collection as JSON + restore.sh |

## Not included on purpose
- **Secret keys**: the .env files list every key, but the secret ones are blank. Fill in your own.
- **node_modules / Python packages**: rebuilt by `yarn install` (frontend) and `pip install -r requirements.txt` (backend).

## Run it locally
1. Start MongoDB, then `cd database && ./restore.sh` (or run `python backend/seed.py` for a fresh demo).
2. `cd backend && pip install -r requirements.txt && uvicorn server:app --port 8001`
3. `cd frontend && yarn install && yarn dev` and open http://localhost:3000
