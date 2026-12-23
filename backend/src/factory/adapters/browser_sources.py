"""Read-only, administrator-pinned API inputs. The browser only sends one of three names."""
import json
import re
from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx

from factory.domain.sheets import ensure
from factory.domain.workflow import digest

SETTINGS = Path("/run/secrets/browser_sources")


def endpoint(kind: str, item: dict):
    if kind == "rest":
        url = item["url"]
        parts = urlsplit(url)
        ensure(parts.scheme == "https" and parts.hostname and not parts.username
               and not parts.password and not parts.fragment, "HTTPS_ONLY")
        return url
    doc = quote(item["document"], safe="")
    tab = quote(item["sheet"], safe="")
    area = item["range"]
    ensure(re.fullmatch(r"[A-Z]{1,3}[1-9]\d{0,5}:[A-Z]{1,3}[1-9]\d{0,5}", area), "EXPECTED_RANGE")
    if kind == "sheets":
        a1 = quote("'" + item["sheet"].replace("'", "''") + "'!" + area, safe="")
        return (f"https://sheets.googleapis.com/v4/spreadsheets/{doc}/values/{a1}"
                "?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE")
    ensure(kind == "excel", "UNKNOWN_FEED")
    return (f"https://graph.microsoft.com/v1.0/me/drive/items/{doc}/workbook/"
            f"worksheets/{tab}/range(address='{area}')")


def records(kind, body):
    if kind == "rest":
        rows = body["items"] if isinstance(body, dict) else body
        ensure(isinstance(rows, list), "EXPECTED_LIST")
        return rows
    matrix = body["values"]
    ensure(isinstance(matrix, list) and 2 <= len(matrix) <= 51, "EXPECTED_RANGE")
    header, *values = matrix
    ensure(isinstance(header, list) and all(isinstance(k, str) for k in header)
           and len(set(header)) == len(header), "BAD_HEADER")
    ensure(all(isinstance(row, list) and len(row) <= len(header) for row in values), "BAD_ROW")
    return [dict(zip(header, row + [""] * (len(header) - len(row)))) for row in values]


class HttpSources:
    def __init__(self, settings=SETTINGS, transport=None):
        self.settings = settings
        self.transport = transport

    def read(self, kind, *, sample_only=False):
        ensure(kind in {"rest", "sheets", "excel"}, "UNKNOWN_FEED")
        config = json.loads(self.settings.read_text()) if self.settings.is_file() else {}
        demo = kind not in config
        ensure(not sample_only or demo, "PRIVATE_CONNECTOR")
        item = {} if demo else config[kind]
        url = f"http://pa_graph:8000/samples/{kind}" if demo else endpoint(kind, item)
        headers = {"Accept": "application/json"}
        if item.get("bearer"):
            headers["Authorization"] = "Bearer " + item["bearer"]
        with httpx.Client(timeout=12, trust_env=False, follow_redirects=False, transport=self.transport) as http:
            with http.stream("GET", url, headers=headers) as response:
                response.raise_for_status()
                data = bytearray()
                for chunk in response.iter_bytes(chunk_size=8192):
                    data.extend(chunk)
                    ensure(len(data) <= 262144, "TABLE_TOO_LARGE")
        return records(kind, json.loads(data)), digest([kind, url]), demo
