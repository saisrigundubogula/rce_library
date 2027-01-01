# RCE Digital Library

**Discover Knowledge. Explore Possibilities.**

An AI-powered digital library management platform developed for Ramachandra College of Engineering. The application provides a centralized platform for book discovery, borrowing management, student services, and librarian operations, with an AI assistant for answering library-related queries.

## Features

- **Book Discovery:** Search and filter books by title, author, ISBN, category, and availability.
- **Student Portal:** Manage profiles, borrowing requests, active loans, due dates, and borrowing history.
- **Librarian Dashboard:** Manage books, inventory, borrowing approvals, returns, student records, and feedback.
- **AI Knowledge Assistant:** Answers library-related questions using live catalogue data through the Groq API.
- **Borrowing Management:** Handles book availability, borrowing limits, approvals, returns, and overdue fines.
- **Analytics:** Interactive dashboards for inventory and circulation statistics.
- **Feedback System:** Allows students to submit ratings and book suggestions.

## Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS, shadcn/ui |
| Backend | Python, FastAPI |
| Database | MongoDB Atlas |
| AI Integration | Groq API, GPT-OSS 120B |
| Authentication | JWT, bcrypt, HTTP-only cookies |
| Data Visualization | Recharts |
| Version Control | Git, GitHub |

## AI Integration

The AI assistant uses the Groq API to provide natural-language responses to library-related questions.

- Retrieves relevant book records from MongoDB.
- Uses actual catalogue information as AI context.
- Provides information about book availability and location.
- Streams responses using Server-Sent Events (SSE).
- Keeps API credentials securely on the backend.

## Project Structure

```text
rce_library/
├── backend/
│   ├── lib/
│   ├── models/
│   ├── routers/
│   ├── server.py
│   ├── storage.py
│   └── seed.py
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       └── lib/
├── docs/
│   └── supabase_schema.sql
└── README.md
```

## Security

- Password hashing using bcrypt.
- JWT-based authentication.
- Role-based access control.
- Server-side validation and authorization.
- Secure HTTP-only session cookies.
- Environment-based API key management.

## Installation

**1. Clone the repository**

```bash
git clone https://github.com/saisrigundubogula/rce_library.git
cd rce_library
```

**2. Set up the backend**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Configure the required environment variables in `backend/.env`, including MongoDB connection details, session secret, and Groq API key.

**3. Start the backend**

```bash
python seed.py
uvicorn server:app --reload --port 8001
```

**4. Start the frontend**

```bash
cd frontend
yarn install
yarn dev
```

Application: `http://localhost:3000`

## Deployment

- Frontend and backend: Render
- Database: MongoDB Atlas
- AI integration: Groq API

## Project Details

- **Project:** RCE Digital Library
- **Role:** Team Lead
- **Achievement:** Hackathon Runner-up
- **Institution:** Ramachandra College of Engineering

---

**GitHub Repository:** https://github.com/saisrigundubogula/rce_library
