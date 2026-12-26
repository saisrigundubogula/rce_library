"""Resolve edition-specific Open Library covers for catalogue books.

Run: cd /app/backend && python fetch_covers.py [--force]
Idempotent: books that already have a cover_path are skipped unless --force.
When object storage is configured, covers are copied there. In local development,
verified ISBN URLs are saved directly so cover references survive deployment.
"""

import asyncio
import os
import sys
import uuid

import requests

from lib.db import db
from storage import APP_NAME, put_object

UA = {"User-Agent": "RCE-Digital-Library/1.0 (college library catalogue)"}
MIN_BYTES = 4000  # Open Library placeholders / blanks are tiny


def _download(url: str) -> bytes | None:
    r = requests.get(url, headers=UA, timeout=25, allow_redirects=True)
    if r.status_code == 404:
        return None
    r.raise_for_status()
    if "image" not in r.headers.get("Content-Type", ""):
        return None
    return r.content if len(r.content) >= MIN_BYTES else None


def _normalize_isbn(value: str) -> str | None:
    isbn = value.replace("-", "").replace(" ", "").upper()
    if len(isbn) == 13 and isbn.isdigit():
        checksum = sum(int(digit) * (1 if index % 2 == 0 else 3) for index, digit in enumerate(isbn[:12]))
        return isbn if (10 - checksum % 10) % 10 == int(isbn[-1]) else None
    if len(isbn) == 10 and isbn[:9].isdigit() and (isbn[-1].isdigit() or isbn[-1] == "X"):
        checksum = sum(int(digit) * (10 - index) for index, digit in enumerate(isbn[:9]))
        check_digit = (11 - checksum % 11) % 11
        expected = "X" if check_digit == 10 else str(check_digit)
        return isbn if expected == isbn[-1] else None
    return None


def _cover_url(isbn: str) -> str | None:
    normalized = _normalize_isbn(isbn)
    if not normalized:
        return None
    url = f"https://covers.openlibrary.org/b/isbn/{normalized}-M.jpg?default=false"
    with requests.get(url, headers=UA, timeout=25, stream=True) as response:
        if response.status_code == 404:
            return None
        response.raise_for_status()
        if response.headers.get("Content-Type", "").startswith("image/"):
            return url
    return None

async def main(force: bool) -> None:
    await db.books.update_many(
        {
            "cover_path": {"$regex": "^https://covers\\.openlibrary\\.org/b/isbn/"},
            "cover_lookup_status": {"$ne": "available"},
        },
        {"$set": {"cover_lookup_status": "available"}},
    )
    query = {} if force else {
        "$and": [
            {"$or": [{"cover_path": None}, {"cover_path": {"$exists": False}}]},
            {"cover_lookup_status": {"$ne": "unavailable"}},
        ]
    }
    books = await db.books.find(query, {"_id": 0, "id": 1, "title": 1, "author": 1, "isbn": 1}).to_list(500)
    print(f"{len(books)} books to process")
    found = missed = 0
    use_object_storage = bool(os.environ.get("EMERGENT_STORAGE_KEY"))
    for b in books:
        isbn = b.get("isbn", "")
        if use_object_storage:
            normalized = _normalize_isbn(isbn)
            data = await asyncio.to_thread(
                _download,
                f"https://covers.openlibrary.org/b/isbn/{normalized}-M.jpg?default=false",
            ) if normalized else None
            if not data:
                missed += 1
                print(f"  MISS   {b['title']} ({isbn or 'no ISBN'})")
                await db.books.update_one(
                    {"id": b["id"]},
                    {"$set": {"cover_lookup_status": "unavailable"}},
                )
                await asyncio.sleep(3.1)
                continue
            path = f"{APP_NAME}/covers/{uuid.uuid4()}.jpg"
            await asyncio.to_thread(put_object, path, data, "image/jpeg")
            source = "stored"
        else:
            path = await asyncio.to_thread(_cover_url, isbn)
            if not path:
                missed += 1
                print(f"  MISS   {b['title']} ({isbn or 'no ISBN'})")
                await db.books.update_one(
                    {"id": b["id"]},
                    {"$set": {"cover_lookup_status": "unavailable"}},
                )
                await asyncio.sleep(3.1)
                continue
            source = "ISBN URL"

        await db.books.update_one(
            {"id": b["id"]},
            {"$set": {"cover_path": path, "cover_lookup_status": "available"}},
        )
        found += 1
        print(f"  OK     [{source:8}] {b['title']}")
        await asyncio.sleep(3.1)
    print(f"done: {found} covers referenced, {missed} without an exact-ISBN cover (typographic cover kept)")


if __name__ == "__main__":
    asyncio.run(main("--force" in sys.argv))