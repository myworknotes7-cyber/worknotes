from __future__ import annotations

import logging
from typing import Any


class Metrics:
    def increment(self, name: str, value: int = 1, **labels: Any) -> None:
        return

    def observe(self, name: str, value: float, **labels: Any) -> None:
        return


metrics = Metrics()


def log_kv(logger: logging.Logger, event: str, **fields: Any) -> None:
    parts: list[str] = []
    for key, value in fields.items():
        if value is None:
            continue
        parts.append(f"{key}={value}")
    suffix = " ".join(parts)
    if suffix:
        logger.info("%s %s", event, suffix)
    else:
        logger.info("%s", event)
