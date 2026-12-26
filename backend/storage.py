"""Emergent Object Storage client (managed Tigris) — book cover uploads and reads."""

import mimetypes
import os
from pathlib import Path

import requests

# `or`, not a default= argument: the platform sets this to "" when it has no value.
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "rce-digital-library"

MIME_TYPES = {
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}

LOCAL_STORAGE_DIR = Path(
    os.environ.get("LOCAL_STORAGE_DIR") or Path(__file__).parent / "uploads"
).resolve()


def _local_object(path: str) -> Path:
    target = (LOCAL_STORAGE_DIR / path).resolve()
    if not target.is_relative_to(LOCAL_STORAGE_DIR):
        raise ValueError("Invalid storage path")
    return target


def storage_key() -> str:
    key = os.environ.get("EMERGENT_STORAGE_KEY")
    if not key:  # storage_init has not run for this app
        raise RuntimeError("EMERGENT_STORAGE_KEY is not set")
    return key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    """Upload (overwrites silently if path exists). Returns {"path", "size", "etag"}."""
    if not os.environ.get("EMERGENT_STORAGE_KEY"):
        target = _local_object(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return {"path": path, "size": len(data), "etag": ""}
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": storage_key(), "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str) -> tuple[bytes, str]:
    """Download. Returns (content_bytes, content_type)."""
    if not os.environ.get("EMERGENT_STORAGE_KEY"):
        target = _local_object(path)
        return target.read_bytes(), mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": storage_key()}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")