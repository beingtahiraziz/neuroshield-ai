"""Structured logging setup (Phase 4: stdlib logging, JSON-ready in Phase 5)."""
import logging

def configure_logging(level: int = logging.INFO) -> None:
    logging.basicConfig(level=level,
                        format="%(asctime)s %(levelname)s %(name)s %(message)s")
