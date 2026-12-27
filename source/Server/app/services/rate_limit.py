"""Spacing between requests and a persisted daily quota."""

import json
import threading
import time
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from app.errors import RateLimitError

QUOTA_TIMEZONE = ZoneInfo("America/Los_Angeles")
MARGIN_SECONDS = 0.3


class RateLimiter:
    """Allow one request per interval and at most `per_day` requests a day."""

    def __init__(
        self,
        per_minute: int,
        per_day: int,
        state_file: Path,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.interval = 60 / per_minute + MARGIN_SECONDS
        self.per_day = per_day
        self._state_file = state_file
        self._clock = clock
        self._sleep = sleep
        self._lock = threading.Lock()
        self._next_slot = 0.0

    def _used_today(self) -> tuple[str, int]:
        today = datetime.now(QUOTA_TIMEZONE).date().isoformat()
        try:
            state = json.loads(self._state_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return today, 0
        return today, state["used"] if state.get("date") == today else 0

    def remaining_today(self) -> int:
        """Requests left before the daily quota resets."""
        return max(self.per_day - self._used_today()[1], 0)

    def acquire(self) -> None:
        """Wait for the next slot and count one request against today."""
        with self._lock:
            today, used = self._used_today()
            if used >= self.per_day:
                raise RateLimitError(
                    "The daily Gemini quota is used up. It resets at midnight Pacific."
                )
            wait = self._next_slot - self._clock()
            if wait > 0:
                self._sleep(wait)
            self._next_slot = self._clock() + self.interval
            self._state_file.parent.mkdir(parents=True, exist_ok=True)
            self._state_file.write_text(
                json.dumps({"date": today, "used": used + 1}), encoding="utf-8"
            )
