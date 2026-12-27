
"""RCE Knowledge Assistant — server-side, catalogue-grounded, streaming SSE.

The model never answers from thin air: before every turn the backend queries the
live Mongo catalogue and injects the matching records as grounding context. If no
AI key is configured the stream returns a friendly error event instead of failing.
"""

import json
import logging

logger = logging.getLogger(__name__)
import os
import re
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "vendor"))

from emergentintegrations.llm.chat import LlmChat, TextDelta, StreamDone, UserMessage

from lib.db import db
from models.models import ChatRequest, ChatSuggestions

router = APIRouter()


def _now_iso() -> datetime:
    return datetime.now(timezone.utc)

MODEL_PROVIDER = "gemini"
MODEL_NAME = "gemini-3.8-flash"

SYSTEM_PROMPT = """You are the RCE Knowledge Assistant for the Ramachandra College of Engineering Digital Library (Eluru, Andhra Pradesh, India). You help students discover books, locate them on the shelves, check live availability and understand library procedures.

STRICT GROUNDING RULES:
- Only cite books that appear in the LIVE CATALOGUE CONTEXT provided with the user's message. Never invent titles, authors, ISBNs, shelf numbers, racks, floors or availability counts.
- If the context has no matching book, say you could not find it in the RCE catalogue, name the closest categories available, and suggest browsing Discover Books.
- For availability or location answers, quote the exact figures: copies available, floor, rack and shelf.
- Library policy you may quote: loan period 14 days, maximum 3 books per student, one renewal via the librarian, overdue fine Rs. 5 per day, reference books are in-library only.
- Style: concise and warm. Use short markdown: bold for book titles, bullets for lists. At most ~120 words unless asked for more. End with a small helpful nudge."""

SUGGESTIONS = [
    "Where can I find Python books?",
    "Is Database System Concepts available?",
    "Which shelf contains operating systems books?",
    "Suggest books for learning SQL.",
    "Show me books related to artificial intelligence.",
    "How many books can I borrow and for how long?",
]

STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "for", "of", "in", "on", "to", "and", "or", "any",
    "can", "could", "would", "you", "i", "me", "my", "we", "please", "where", "which", "what",
    "show", "tell", "give", "find", "get", "do", "does", "did", "has", "have", "how", "many",
    "much", "there", "that", "this", "it", "its", "be", "been", "at", "by", "with", "about",
    "suggest", "recommend", "book", "books", "shelf", "shelves", "rack", "available",
    "library", "rce", "college", "some", "all", "from", "related", "looking", "need", "help",
}


def _keywords(question: str) -> list[str]:
    tokens = re.findall(r"[a-zA-Z0-9+#.]{2,}", question.lower())
    return [t.strip(".") for t in tokens if t not in STOPWORDS][:8]


async def _catalogue_context(question: str) -> str:
    kws = _keywords(question)
    if not kws:
        return ""
    conds: list[dict] = []
    for kw in kws:
        rx = {"$regex": re.escape(kw), "$options": "i"}
        conds += [
            {"title": rx},
            {"author": rx},
            {"isbn": rx},
            {"description": rx},
            {"category_name": rx},
            {"book_code": rx},
        ]
    docs = await db.books.find({"$or": conds}).sort("times_borrowed", -1).to_list(10)
    if not docs:
        cat_conds = [{"name": {"$regex": re.escape(kw), "$options": "i"}} for kw in kws]
        cats = await db.categories.find({"$or": cat_conds}).to_list(3)
        if cats:
            docs = await db.books.find({"category": {"$in": [c["slug"] for c in cats]}}).to_list(10)
    if not docs:
        return "No catalogue entries matched this question."

    lines = []
    for d in docs:
        lines.append(
            f"- {d['title']} by {d['author']} | {d.get('category_name', d['category'])}"
            f" | ISBN {d.get('isbn') or 'n/a'} | code {d.get('book_code', 'n/a')}"
            f" | {d['available_copies']}/{d['total_copies']} copies available"
            f" | Location: {d.get('floor') or 'Main block'}, Rack {d.get('rack_number') or '-'}, Shelf {d.get('shelf_number') or '-'}"
        )
    return "\n".join(lines)


def _llm(api_key: str, history: list[dict]) -> LlmChat:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, *history]
    return LlmChat(
        api_key=api_key,
        session_id=f"rce-lib-{uuid.uuid4()}",
        system_message=SYSTEM_PROMPT,
        initial_messages=messages,
    ).with_model(MODEL_PROVIDER, MODEL_NAME)


@router.get("/assistant/suggestions", response_model=ChatSuggestions)
async def assistant_suggestions():
    return ChatSuggestions(suggestions=SUGGESTIONS)


@router.post("/assistant/chat")
async def assistant_chat(body: ChatRequest):
    session_id = body.session_id or str(uuid.uuid4())
    question = body.message.strip()

    history_docs = (
        await db.chatbot_conversations.find({"session_id": session_id})
        .sort("created_at", 1)
        .to_list(40)
    )
    history = [{"role": d["role"], "content": d["content"]} for d in history_docs][-12:]
    context = await _catalogue_context(question)
    augmented = f"{question}\n\n[LIVE CATALOGUE CONTEXT]\n{context}"

    await db.chatbot_conversations.insert_one(
        {"session_id": session_id, "role": "user", "content": question, "created_at": _now_iso()}
    )

    # The user's own Gemini key wins when present; otherwise the platform universal key.
    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("EMERGENT_LLM_KEY") or ""

    async def events():
        if not api_key:
            yield 'data: {"error": "The AI assistant is not configured yet. Add a GEMINI_API_KEY to enable it."}\n\n'
            yield f'data: {{"done": true, "session_id": "{session_id}"}}\n\n'
            return
        try:
            chat = _llm(api_key, history)
            reply: list[str] = []
            async for ev in chat.stream_message(UserMessage(text=augmented)):
                if isinstance(ev, TextDelta):
                    reply.append(ev.content)
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            full = "".join(reply)
            yield f"data: {json.dumps({'done': True, 'session_id': session_id})}\n\n"
        except Exception as exc:  # never end the stream silently
            logger.exception("Gemini chatbot request failed")
            msg = str(exc)
            if "budget" in msg.lower() or "402" in msg:
                msg = "The AI assistant is out of credits for now. Please top up the key and try again."
            elif "not allowed" in msg.lower() or "not found" in msg.lower():
                msg = "The AI model is unavailable right now. Please try again later."
            else:
                msg = "The assistant could not reply just now. Please try again in a moment."
            yield f"data: {json.dumps({'error': msg})}\n\n"
            return
        await db.chatbot_conversations.insert_one(
            {"session_id": session_id, "role": "assistant", "content": full, "created_at": _now_iso()}
        )

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
