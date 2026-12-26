"""One read-only public board. A shared cache bounds Actor calls across Studio accounts."""
from html.parser import HTMLParser
from pathlib import Path
import os
import re
from threading import Lock
from time import monotonic

import httpx

URL = "https://" + os.getenv("ATOMS_STUDIO_HOST", "studio.example.invalid") + "/tenders.html"
ACTOR = "https://api.apify.com/v2/acts/apify~website-content-crawler/run-sync-get-dataset-items"


class BoardParser(HTMLParser):
    fields = {"a": "reference", "strong": "state", "small": "days", "b": "title", "p": "action"}

    def __init__(self):
        super().__init__()
        self.rows = []
        self.posts = []
        self.row = None
        self.field = None

    def handle_starttag(self, tag, attrs):
        if tag == "article":
            if self.row is not None:
                raise ValueError("Nested notice")
            self.row = {"anchor": dict(attrs).get("id")}
        self.field = self.fields.get(tag)

    def handle_data(self, data):
        if self.row is not None and self.field:
            self.row[self.field] = self.row.get(self.field, "") + data

    def handle_endtag(self, tag):
        self.field = None
        if tag == "article" and self.row is not None:
            if (self.row.get("anchor") or "").startswith("post-"):
                self.posts.append(self.row)
                self.row = None
                return
            days = re.fullmatch(r"([0-9]{1,3}) days? left", self.row.get("days", ""))
            if not days:
                raise ValueError("Invalid closing date")
            self.row["days"] = int(days[1])
            self.rows.append(self.row)
            self.row = None


def parse_board(data):
    if (not isinstance(data, list) or len(data) != 1 or not isinstance(data[0], dict)
            or data[0].get("url") != URL or not isinstance(data[0].get("html"), str)
            or len(data[0]["html"]) > 100_000):
        raise ValueError("Unexpected crawl result")
    parser = BoardParser()
    parser.feed(data[0]["html"])
    parser.close()
    if parser.row is not None:
        raise ValueError("Truncated board")
    return notices(parser.rows), social_posts(parser.posts)


def social_posts(items):
    if len(items) > 20:
        raise ValueError("Too many posts")
    posts = []
    for item in items:
        ref, platform = item.get("reference", ""), item.get("state", "")
        anchor, author, message = item.get("anchor", ""), item.get("title", ""), item.get("action", "")
        if (platform not in ("X", "Facebook", "LinkedIn") or not re.fullmatch(r"post-\d{1,3}", anchor)
                or not re.fullmatch(r"[A-Z]{2,5}-[0-9]{3}", ref)
                or not all(re.fullmatch(r"[\w .,-]{1,100}", field) for field in (author, message))):
            raise ValueError("Invalid social post")
        posts.append({"platform": platform, "reference": ref, "author": author,
                      "message": message, "source": URL + "#" + anchor})
    return posts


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
        self.rows, self.posts = [], []

    def read(self):
        with self.lock:
            now = self.clock()
            if now < self.expires:
                return {"provider": "Apify", "cached": True, "rows": self.rows, "posts": self.posts}
            if now < self.retry_at:
                return None
            self.retry_at = now + 90
            try:
                key = self.secret.read_text().strip()
                if not key:
                    return None
                response = self.post(
                    ACTOR, headers={"Authorization": "Bearer " + key},
                    params={"timeout": 20, "memory": 512, "clean": "true", "limit": 1},
                    json={"startUrls": [{"url": URL}], "crawlerType": "cheerio",
                          "proxyConfiguration": {"useApifyProxy": True}, "maxCrawlPages": 1,
                          "maxCrawlDepth": 0, "maxRequestRetries": 0, "maxConcurrency": 1,
                          "saveHtml": True, "saveMarkdown": False, "htmlTransformer": "none",
                          "respectRobotsTxtFile": True},
                    follow_redirects=False, timeout=httpx.Timeout(23, connect=3),
                )
                response.raise_for_status()
                self.rows, self.posts = parse_board(response.json())
            except (httpx.HTTPError, OSError, ValueError):
                return None
            self.expires = self.clock() + 3600
            return {"provider": "Apify", "cached": False, "rows": self.rows, "posts": self.posts}
