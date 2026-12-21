"""Deterministic feed adapter and verified claim comparison, with no network access."""

import re
from urllib.parse import urlsplit

from factory.domain.workflow import digest

from .decision import ARTICLE, gate
from .examples import HOSTS, checkpoint


CHANNELS = {
    "gmail.draft@1": ("Gmail", "brief@bank.invalid"),
    "telegram.draft@1": ("Telegram", "sandbox-telegram"),
}
LABELS = {
    "NEW": "New", "UPDATED": "Updated", "DUPLICATE": "Duplicate",
    "REVIEW": "Needs review", "NO_CHANGE": "Unchanged",
}
ITEMS = {"A-41", "B-18", "C-09"}


def discover(snap, config):
    allowed = {"B-18"} if config["university_only"] else ITEMS
    return [a for a in snap.get("articles", []) if a.get("record_key") in allowed]


def _allowed(url, host):
    try:
        parts = urlsplit(url)
        return (parts.scheme == "https" and parts.netloc == host and not parts.fragment
                and not parts.query and parts.path.startswith("/article/"))
    except (TypeError, ValueError):
        return False


def fetch(items, baseline):
    results = []
    for item in items:
        key = item["record_key"]
        host = HOSTS[key[0]]
        accepted = (
            all(item.get(field) is True for field in ("terms", "robots", "rate_allowed", "available"))
            and item.get("method") in ("api", "rss", "html")
            and all(_allowed(item.get(field), host) for field in ("url", "final_url"))
            and isinstance(item.get("headline"), str) and len(item["headline"].encode()) <= 65536
        )
        policy = gate("feed.fetch", accepted, [key], "FETCH_ALLOWED" if accepted else "SOURCE_UNAVAILABLE")
        previous = baseline.get(key, {})
        unchanged = bool(previous.get("etag")) and previous["etag"] == item.get("etag")
        results.append({
            "key": key, "policy": policy, "record": item if accepted else {},
            "cached": previous if accepted and unchanged else None,
        })
    return results


def extract(results):
    """Only the validated projection crosses into the knowledge and digest steps."""
    for result in results:
        raw = result.pop("record")
        cached = result.pop("cached")
        trusted = raw.get("verified") is True and (
            (raw.get("event") == "trial-date" and re.fullmatch(r"\d\d/\d\d", raw.get("value", "")))
            or (raw.get("event") == "hospital-logistics" and raw.get("value") == "trial")
        )
        if trusted:
            result["article"] = cached or checkpoint(raw)
            result["save_ok"] = raw.get("save_ok") is True
    return results


def compare(items, baseline):
    for item in items:
        record, old = item.get("article"), baseline.get(item["key"])
        if record:
            item["old"] = old
            item["same"] = bool(old and record["hash"] == old["hash"])
    return items


def _ref(record):
    return f"{record['record_key']}@{record['version']}"


def _source(record, **links):
    return {
        "id": _ref(record), "source": "web", "location": record["final_url"],
        **{name: record[name] for name in (
            "record_key", "version", "observed_at", "published_at", "excerpt", "reference_only",
        )},
        "valid_until": None, **links,
    }


def _describe(record, prior):
    if record["event"] == "trial-date":
        date = record["value"]
        if prior and prior["value"] != date:
            return f"Lịch thử nghiệm robot đổi từ {prior['value']} sang {date}."
        return f"Lịch thử nghiệm robot ngày {date}."
    return "Bệnh viện công bố thử nghiệm robot giao vật tư."


def verify(items):
    rows, evidence = [], {}
    for item in items:
        article = item.get("article")
        prior = item.get("old")
        links, refs = {}, []
        description = "Không xác minh được bài viết."
        if article:
            siblings = [i["article"] for i in items if i.get("article")
                        and i["article"]["event"] == article["event"]]
            conflicts = [r for r in siblings if r["value"] != article["value"]]
            if conflicts:
                links["conflict_with"] = _ref(conflicts[0])
            elif siblings[0] != article:
                links["duplicates"] = _ref(siblings[0])
            if prior and not item["same"]:
                links["previous"] = _ref(prior)
                evidence[_ref(prior)] = _source(prior)
            evidence[_ref(article)] = _source(article, **links)
            refs = list(dict.fromkeys([_ref(article), *links.values()]))
            description = _describe(article, prior)
        facts = {
            "untrusted": not article or not item.get("save_ok"),
            "same": item.get("same") is True and "conflict_with" not in links,
            "copy": "duplicates" in links, "conflict": "conflict_with" in links,
            "changed": bool(prior), "verified": bool(article),
        }
        result = ARTICLE.evaluate(facts, refs)
        item["decision"] = result["decision"]
        rows.append({
            **result, "case_ref": item["key"], "title": item["key"],
            "revision": _ref(article) if article else None, "description": description,
            "status": LABELS[result["decision"]], "fetch_policy": item["policy"],
        })
    for row in rows:
        if row["decision"] == "DUPLICATE":
            for original in rows:
                if original["revision"] == evidence[row["revision"]]["duplicates"]:
                    original["evidence_refs"].append(row["revision"])
    return rows, list(evidence.values())


def update(items, baseline):
    result = baseline.copy()
    for item in items:
        if item["decision"] in {"NEW", "UPDATED", "DUPLICATE"}:
            result[item["key"]] = item["article"]
    if any(item["policy"]["decision"] == "BLOCK" or item.get("save_ok") is False for item in items):
        status = "PARTIAL"
    elif not items or any(item["decision"] == "REVIEW" for item in items):
        status = "REVIEW"
    elif any(item["decision"] in {"NEW", "UPDATED"} for item in items):
        status = "OK"
    else:
        status = "NO_CHANGE"
    return status, {"baseline": result}


def summarize(rows):
    return [
        {"description": row["description"], "evidence_refs": row["evidence_refs"]}
        for row in rows if row["decision"] in {"NEW", "UPDATED"}
    ]


def compose(items, skill):
    channel, target = CHANNELS[skill]
    refs = list(dict.fromkeys(ref for item in items for ref in item["evidence_refs"]))
    body = "\n".join(f"• {item['description']} [{', '.join(item['evidence_refs'])}]" for item in items)
    return {
        "case_ref": "WEB-01", "target": target, "channel": channel, "revision": digest(items),
        "evidence_refs": refs, "subject": "Robot bệnh viện · Bản tin thay đổi", "body": body,
    }
