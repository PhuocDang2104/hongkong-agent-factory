"""One read-only public board. A shared cache bounds Actor calls across Studio accounts."""
from pathlib import Path
import re
from threading import Lock
from time import monotonic

import httpx

URL = "https://atoms-vnpt.duckdns.org/tenders.html"
ACTOR = "https://api.apify.com/v2/acts/apify~cheerio-scraper/run-sync-get-dataset-items"
PAGE = """async function pageFunction(context) {
    const $ = context.$;
    return $('article').map((i, item) => ({
        reference: $('a',item).text(), state: $('strong',item).text(),
        days: parseInt($('small',item).text(),10), title: $('b',item).text(),
        action: $('p',item).text(), anchor: $(item).attr('id')
    })).get();
}"""


def notices(data):
    if not isinstance(data, list) or not 1 <= len(data) <= 30:
        raise ValueError("Invalid board")
    rows = []
    for item in data:
        if not isinstance(item, dict):
            raise ValueError("Invalid notice")
        ref, state, days = item.get("reference"), item.get("state"), item.get("days")
        anchor, title, action = item.get("anchor"), item.get("title"), item.get("action")
        if (type(days) is not int or not 0 <= days <= 365 or state not in ("Open", "Closed", "Cancelled")
                or not isinstance(ref, str) or not re.fullmatch(r"[A-Z]{2,5}-[0-9]{3}", ref)
                or not isinstance(anchor, str) or not re.fullmatch(r"notice-[0-9]{1,3}", anchor)
                or not all(isinstance(s, str) and re.fullmatch(r"[\w ·-]{1,80}", s) for s in (title, action))):
            raise ValueError("Invalid notice fields")
        rows.append({"reference": ref, "state": state, "days": days, "title": title,
                     "action": action, "source": URL + "#" + anchor})
    return rows


class TenderBoard:
    def __init__(self, secret: Path, post=httpx.post, clock=monotonic):
        self.secret, self.post, self.clock = secret, post, clock
        self.lock = Lock()
        self.expires = self.retry_at = 0.0
        self.rows = []

    def read(self):
        with self.lock:
            now = self.clock()
            if now < self.expires:
                return {"provider": "Apify", "cached": True, "rows": self.rows}
            if now < self.retry_at:
                return None
            self.retry_at = now + 90
            try:
                key = self.secret.read_text().strip()
                if not key:
                    return None
                response = self.post(
                    ACTOR, headers={"Authorization": "Bearer " + key},
                    params={"timeout": 20, "memory": 512, "clean": "true", "limit": 30},
                    json={"startUrls": [{"url": URL}], "pageFunction": PAGE, "linkSelector": "",
                          "proxyConfiguration": {"useApifyProxy": False}, "maxRequestsPerCrawl": 1,
                          "maxRequestRetries": 0, "maxConcurrency": 1},
                    follow_redirects=False, timeout=httpx.Timeout(23, connect=3),
                )
                response.raise_for_status()
                self.rows = notices(response.json())
            except (httpx.HTTPError, OSError, ValueError):
                return None
            self.expires = self.clock() + 3600
            return {"provider": "Apify", "cached": False, "rows": self.rows}
