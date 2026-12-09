"""
MediRead AI - Worker Container Entrypoint
Allows `python -m worker.main` to boot cleanly in Docker / production environments.
"""

import argparse
import logging
import os
import signal
import sys
import time

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
)
logger = logging.getLogger("mediread.worker.main")

_RUNNING = True


def _handle_shutdown(signum, _frame):
    global _RUNNING
    logger.info("Received signal %s; shutting down MediRead worker cleanly.", signum)
    _RUNNING = False


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="MediRead AI OCR & LLM Worker")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify worker modules can be imported and exit immediately.",
    )
    args = parser.parse_args(argv)

    # Validate core pipeline modules are importable
    from worker.jobs import DocumentProcessor  # noqa: F401

    logger.info(
        "MediRead AI worker initialized (OLLAMA_BASE_URL=%s).",
        os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434"),
    )

    if args.check:
        logger.info("Worker self-check passed.")
        return 0

    signal.signal(signal.SIGTERM, _handle_shutdown)
    signal.signal(signal.SIGINT, _handle_shutdown)

    poll_interval = float(os.getenv("WORKER_POLL_INTERVAL", "15"))
    logger.info("Worker standby loop started (poll_interval=%.1fs).", poll_interval)
    while _RUNNING:
        time.sleep(poll_interval)

    logger.info("MediRead AI worker stopped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
