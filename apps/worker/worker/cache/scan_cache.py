"""
Precomputed scan cache for fast demo playback of known sample documents.
Matches uploaded images by:
  1. Exact SHA-256 hash (instant match for original files uploaded from web/API).
  2. 64-bit perceptual dHash with Hamming distance <= 4 (handles mobile gallery JPEG re-encoding/EXIF strip).
Unknown images miss the cache and run the full live 7-step AI pipeline normally.
"""

from __future__ import annotations

import copy
import hashlib
import io
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from PIL import Image, ImageOps

logger = logging.getLogger("mediread.worker.cache")

DEFAULT_CACHE_PATH = Path(__file__).resolve().parent / "precomputed_scans.json"
_CACHE_MTIME: float = -1.0
_CACHE_ENTRIES: List[Dict[str, Any]] = []
_TRIVIAL_DHASHES = {"0000000000000000", "ffffffffffffffff"}


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_dhash(data: bytes) -> Optional[str]:
    """Compute a 64-bit difference hash (16 hex chars) tolerant to JPEG re-encoding."""
    try:
        with Image.open(io.BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img).convert("L").resize((9, 8), Image.Resampling.LANCZOS)
            pixels = list(img.getdata())
        bits = 0
        for row in range(8):
            row_start = row * 9
            for col in range(8):
                bits = (bits << 1) | (1 if pixels[row_start + col] > pixels[row_start + col + 1] else 0)
        return f"{bits:016x}"
    except Exception as exc:
        logger.debug("Could not compute dHash: %s", exc)
        return None


def hamming_distance(hex_a: str, hex_b: str) -> int:
    try:
        return (int(hex_a, 16) ^ int(hex_b, 16)).bit_count()
    except Exception:
        return 64


def _load_entries(cache_path: Path = DEFAULT_CACHE_PATH) -> List[Dict[str, Any]]:
    global _CACHE_MTIME, _CACHE_ENTRIES
    if not cache_path.is_file():
        return []
    mtime = cache_path.stat().st_mtime
    if mtime == _CACHE_MTIME and _CACHE_ENTRIES:
        return _CACHE_ENTRIES
    try:
        raw = json.loads(cache_path.read_text(encoding="utf-8"))
        entries = raw.get("entries", []) if isinstance(raw, dict) else raw
        if isinstance(entries, list):
            _CACHE_ENTRIES = entries
            _CACHE_MTIME = mtime
            return _CACHE_ENTRIES
    except Exception as exc:
        logger.warning("Failed to load precomputed scan cache %s: %s", cache_path, exc)
    return []


def lookup_precomputed_scan(
    data: bytes,
    doc_type: Optional[str] = None,
    cache_path: Path = DEFAULT_CACHE_PATH,
    max_hamming: int = 4,
) -> Optional[Dict[str, Any]]:
    """
    Look up precomputed AI pipeline result for uploaded image bytes.
    Returns a deep copy of the cached result dict on hit, or None on miss.
    """
    if os.getenv("MEDIREAD_DISABLE_PRECOMPUTED_CACHE", "").lower() in ("1", "true", "yes"):
        return None

    entries = _load_entries(cache_path)
    if not entries:
        return None

    sha = compute_sha256(data)

    # 1. Exact SHA-256 match (prefer same doc_type, fallback to any doc_type)
    exact_fallback = None
    for entry in entries:
        if entry.get("sha256") == sha and isinstance(entry.get("result"), dict):
            if not doc_type or entry.get("doc_type") == doc_type:
                logger.info(
                    "[PRECOMPUTED CACHE HIT - SHA256] matched sample '%s' (doc_type=%s)",
                    entry.get("source_file"),
                    entry.get("doc_type"),
                )
                return copy.deepcopy(entry["result"])
            exact_fallback = entry

    if exact_fallback is not None:
        logger.info(
            "[PRECOMPUTED CACHE HIT - SHA256] matched sample '%s' (cached doc_type=%s)",
            exact_fallback.get("source_file"),
            exact_fallback.get("doc_type"),
        )
        return copy.deepcopy(exact_fallback["result"])

    # 2. Perceptual dHash fallback (handles mobile gallery recompression / webp->jpg)
    dhash = compute_dhash(data)
    if not dhash or dhash in _TRIVIAL_DHASHES:
        return None

    best_entry = None
    best_dist = max_hamming + 1
    for entry in entries:
        entry_dhash = entry.get("dhash")
        if not entry_dhash or entry_dhash in _TRIVIAL_DHASHES:
            continue
        if doc_type and entry.get("doc_type") and entry.get("doc_type") != doc_type:
            continue
        dist = hamming_distance(dhash, entry_dhash)
        if dist < best_dist:
            best_dist = dist
            best_entry = entry

    if best_entry is not None and isinstance(best_entry.get("result"), dict):
        logger.info(
            "[PRECOMPUTED CACHE HIT - dHash dist=%d] matched sample '%s' (doc_type=%s)",
            best_dist,
            best_entry.get("source_file"),
            best_entry.get("doc_type"),
        )
        return copy.deepcopy(best_entry["result"])

    return None


def save_precomputed_cache(entries: List[Dict[str, Any]], cache_path: Path = DEFAULT_CACHE_PATH) -> None:
    global _CACHE_MTIME, _CACHE_ENTRIES
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1,
        "count": len(entries),
        "entries": entries,
    }
    cache_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    _CACHE_ENTRIES = entries
    _CACHE_MTIME = cache_path.stat().st_mtime
