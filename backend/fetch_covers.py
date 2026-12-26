"""Fetch real book covers (Open Library, by ISBN, then by title+author) into object storage.

Run: cd /app/backend && python fetch_covers.py [--force]
Idempotent: books that already have a cover_path are skipped unless --force.
Covers are stored in the app's own object storage and served via /api/files/covers/...
so the site never hotlinks a third party.
"""

import asyncio
import sys
import uuid

import requests

from lib.db import db
from storage import APP_NAME, put_object

UA = {"User-Agent": "RCE-Digital-Library/1.0 (college library catalogue)"}
MIN_BYTES = 4000  # Open Library placeholders / blanks are tiny


def _download(url: str) -> bytes | None:
    try:
        r = requests.get(url, headers=UA, timeout=25, allow_redirects=True)
    except requests.RequestException:
        return None
    if r.status_code != 200 or "image" not in r.headers.get("Content-Type", ""):
        return None
    return r.content if len(r.content) >= MIN_BYTES else None


def _by_isbn(isbn: str) -> bytes | None:
    if not isbn:
        return None
    return _download(f"https://covers.openlibrary.org/b/isbn/{isbn}-L.jpg?default=false")


def _by_search(title: str, author: str) -> bytes | None:
    first_author = author.split("&")[0].split(",")[0].strip()
    last_name = first_author.replace("Dr.", "").split()[-1] if first_author else ""
    attempts = [
        {"title": title, "author": first_author},
        {"q": f"{title} {last_name}"},  # free-text search catches Indian editions the fielded one misses
    ]
    docs: list[dict] = []
    for params in attempts:
        try:
            r = requests.get(
                "https://openlibrary.org/search.json",
                params={**params, "limit": 5, "fields": "cover_i,title"},
                headers=UA,
                timeout=25,
            )
            docs = r.json().get("docs", []) if r.status_code == 200 else []
        except (requests.RequestException, ValueError):
            docs = []
        for d in docs:
            if d.get("cover_i"):
                data = _download(f"https://covers.openlibrary.org/b/id/{d['cover_i']}-L.jpg?default=false")
                if data:
                    return data
    return None




async def main(force: bool) -> None:
    query = {} if force else {"$or": [{"cover_path": None}, {"cover_path": {"$exists": False}}]}
    books = await db.books.find(query, {"_id": 0, "id": 1, "title": 1, "author": 1, "isbn": 1}).to_list(500)
    print(f"{len(books)} books to process")
    found = missed = 0
    for b in books:
        data = await asyncio.to_thread(_by_isbn, b.get("isbn", ""))
        source = "isbn"
        if not data:
            data = await asyncio.to_thread(_by_search, b["title"], b["author"])
            source = "search"
        if not data:
            missed += 1
            print(f"  MISS   {b['title']}")
            continue
        path = f"{APP_NAME}/covers/{uuid.uuid4()}.jpg"
        await asyncio.to_thread(put_object, path, data, "image/jpeg")
        await db.books.update_one({"id": b["id"]}, {"$set": {"cover_path": path}})
        found += 1
        print(f"  OK     [{source:6}] {b['title']} ({len(data) // 1024} KB)")
    print(f"done: {found} covers stored, {missed} without a published cover (typographic cover kept)")


if __name__ == "__main__":
    asyncio.run(main("--force" in sys.argv))