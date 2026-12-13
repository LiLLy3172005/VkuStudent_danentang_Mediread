"""
Precompute MediRead AI 7-step scan results for sample demo datasets:
  - backend/Sample_test/Phieu xet nghiem mau  (doc_type = lab_report)
  - backend/Sample_test/Don thuoc             (doc_type = prescription)

Saves results to apps/worker/worker/cache/precomputed_scans.json keyed by both
SHA-256 and perceptual 64-bit dHash so web & mobile demo uploads return in <0.3s.
Supports resuming from existing precomputed_scans.json and fast Gemini extraction
(with automatic fallback to local Ollama).
"""

from __future__ import annotations

import json
import logging
import os
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "apps" / "api"))
sys.path.insert(0, str(ROOT / "apps" / "worker"))

# Disable cache lookup while generating fresh precomputed outputs
os.environ["MEDIREAD_DISABLE_PRECOMPUTED_CACHE"] = "1"

# Load .env into environment so GEMINI_API_KEY / OLLAMA_BASE_URL are available
env_file = ROOT / ".env"
if env_file.is_file():
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
)
logger = logging.getLogger("mediread.precompute")

from worker.cache.scan_cache import (
    DEFAULT_CACHE_PATH,
    compute_dhash,
    compute_sha256,
    save_precomputed_cache,
)
from worker.jobs import DocumentProcessor

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic"}
GEMINI_MODEL = "gemini-flash-lite-latest"

DATASETS = [
    (ROOT / "backend" / "Sample_test" / "Phieu xet nghiem mau", "lab_report"),
    (ROOT / "backend" / "Sample_test" / "Don thuoc", "prescription"),
]


def _call_gemini(prompt: str, api_key: str, json_mode: bool = True) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={api_key}"
    gen_cfg = {"temperature": 0.0, "maxOutputTokens": 4096}
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": gen_cfg,
    }
    with httpx.Client(timeout=45.0) as client:
        resp = client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
    candidates = data.get("candidates") or []
    parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
    text = "".join(p.get("text", "") for p in parts).strip()
    return text


def _load_existing() -> list[dict]:
    if not DEFAULT_CACHE_PATH.is_file():
        return []
    try:
        raw = json.loads(DEFAULT_CACHE_PATH.read_text(encoding="utf-8"))
        entries = raw.get("entries", []) if isinstance(raw, dict) else raw
        if isinstance(entries, list):
            return entries
    except Exception as exc:
        logger.warning("Could not load existing cache: %s", exc)
    return []


def main() -> int:
    processor = DocumentProcessor()

    # Use Gemini Flash for fast batch extraction/RAG when GEMINI_API_KEY is available
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        orig_extract_call = processor.extraction_service._call_ollama

        def _fast_extract_call(prompt: str) -> str:
            try:
                out = _call_gemini(prompt, gemini_key, json_mode=True)
                if out:
                    return out
            except Exception as exc:
                logger.warning("Gemini extraction failed (%s), falling back to Ollama", exc)
            return orig_extract_call(prompt)

        processor.extraction_service._call_ollama = _fast_extract_call
        logger.info("Fast precomputation enabled via Gemini (%s) with Ollama fallback.", GEMINI_MODEL)

    entries = _load_existing()
    cached_keys = {(e.get("sha256"), e.get("doc_type")) for e in entries}
    logger.info("Loaded %d existing cached entries.", len(entries))
    failures = []

    with tempfile.TemporaryDirectory(prefix="mediread_precompute_") as tmp_dir:
        tmp_root = Path(tmp_dir)

        for folder, doc_type in DATASETS:
            if not folder.is_dir():
                logger.warning("Folder not found, skipping: %s", folder)
                continue

            files = sorted(
                p for p in folder.iterdir()
                if p.is_file() and p.suffix.lower() in IMAGE_EXTS
            )
            logger.info("=== Processing %d files in %s (%s) ===", len(files), folder.name, doc_type)

            for idx, img_path in enumerate(files, start=1):
                data = img_path.read_bytes()
                sha = compute_sha256(data)
                if (sha, doc_type) in cached_keys:
                    logger.info("[%d/%d] SKIP (already cached) %s", idx, len(files), img_path.name)
                    continue

                t0 = time.perf_counter()
                try:
                    dhash = compute_dhash(data)
                    work_dir = tmp_root / f"{doc_type}_{idx}"
                    result = processor.process_document(
                        file_path=img_path,
                        doc_type=doc_type,
                        patient_sex="unknown",
                        age_group="unknown",
                        work_dir=work_dir,
                    )
                    # Do not persist ephemeral temp path in cache JSON
                    result["masked_image_path"] = ""

                    elapsed = time.perf_counter() - t0
                    entries.append({
                        "source_file": f"{folder.name}/{img_path.name}",
                        "doc_type": doc_type,
                        "sha256": sha,
                        "dhash": dhash,
                        "result": result,
                    })
                    cached_keys.add((sha, doc_type))
                    save_precomputed_cache(entries, DEFAULT_CACHE_PATH)

                    logger.info(
                        "[%d/%d] OK %-45s | %.1fs | conf=%.2f | labs=%d meds=%d exps=%d",
                        idx,
                        len(files),
                        img_path.name[:45],
                        elapsed,
                        float(result.get("ocr_confidence") or 0.0),
                        len(result.get("lab_results") or []),
                        len(result.get("medications") or []),
                        len(result.get("explanations") or []),
                    )
                except Exception as exc:
                    elapsed = time.perf_counter() - t0
                    logger.error("[%d/%d] FAILED %s (%.1fs): %s", idx, len(files), img_path.name, elapsed, exc)
                    failures.append((f"{folder.name}/{img_path.name}", str(exc)))

    logger.info("=== DONE: %d cached, %d failed -> %s ===", len(entries), len(failures), DEFAULT_CACHE_PATH)
    if failures:
        for fname, err in failures:
            logger.error("  FAIL %s: %s", fname, err)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
