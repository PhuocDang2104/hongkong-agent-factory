from datetime import datetime, timezone
from pathlib import Path
from time import time


class SystemClock:
    def now(self):
        return datetime.now(timezone.utc)


class TestClock:
    def now(self):
        stamp = Path("/clock/timestamp")
        return datetime.fromtimestamp(float(stamp.read_text()) if stamp.exists() else time(), timezone.utc)
