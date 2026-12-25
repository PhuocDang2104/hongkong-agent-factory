import httpx
import pytest

from factory.adapters.apify import ACTOR, URL, TenderBoard, notices, parse_board
from factory.adapters.models.discovery import project_title


def row(**changes):
    return {"reference": "IT-104", "days": 2, "state": "Open", "anchor": "notice-2",
            "title": "Networks", "action": "Submit plan"} | changes


@pytest.mark.parametrize("data", [
    [], [1], [row(anchor="//elsewhere")], [row(title="<script>")], [row(days=True)],
    [row(state="Approved")], [row(days=-1)], [row(action="=COMMAND")], [row()] * 31,
])
def test_invalid_actor_response(data):
    with pytest.raises(ValueError):
        notices(data)


HTML = ('<article id="notice-2"><small>2 days left</small><a href="#notice-2">IT-104</a>'
        '<strong>Open</strong><b>Networks</b><p>Submit plan &#xb7; IT</p></article>')


@pytest.mark.parametrize("data", [
    [], [{}], [{"url": URL + "/other", "html": HTML}], [{"url": URL, "html": HTML[:-2]}],
    [{"url": URL, "html": HTML.replace("2 days", "some days")}], [{"url": URL, "html": HTML * 31}],
])
def test_invalid_board_page(data):
    with pytest.raises(ValueError):
        parse_board(data)


POST = ('<article id="post-1"><small>2h ago</small><a href="#notice-2">IT-104</a>'
        '<strong>X</strong><b>Network Team</b><p>Slow delivery</p></article>')


def test_post_identity_and_scope():
    rows, posts = parse_board([{"url": URL, "html": HTML + POST}])
    assert len(rows) == 1
    assert posts == [{"platform": "X", "reference": "IT-104", "author": "Network Team",
                      "message": "Slow delivery", "source": URL + "#post-1"}]


@pytest.mark.parametrize("post", [POST.replace(">X<", ">Unlisted<"), POST.replace("IT-104", "BAD"),
                                  POST.replace("Slow delivery", "bad|field"), POST * 21])
def test_invalid_post(post):
    with pytest.raises(ValueError):
        parse_board([{"url": URL, "html": HTML + post}])


def test_metered_board_uses_only_approved_input_and_caches(tmp_path):
    requests = []
    now = [1000]
    secret = tmp_path / "token"
    secret.write_text("test-secret")

    def post(url, **kwargs):
        assert url == ACTOR and kwargs["follow_redirects"] is False
        assert kwargs["headers"]["Authorization"] == "Bearer test-secret"
        assert kwargs["json"]["startUrls"] == [{"url": URL}]
        assert kwargs["json"]["maxCrawlPages"] == 1 and kwargs["json"]["maxCrawlDepth"] == 0
        assert kwargs["json"]["respectRobotsTxtFile"] and "pageFunction" not in kwargs["json"]
        requests.append(1)
        return httpx.Response(200, json=[{"url": URL, "html": HTML}], request=httpx.Request("POST", url))

    board = TenderBoard(secret, post, lambda: now[0])
    result = board.read()
    assert result["provider"] == "Apify" and not result["cached"]
    assert result["rows"][0]["source"] == URL + "#notice-2"
    assert result["rows"][0]["action"] == "Submit plan · IT"
    assert board.read()["cached"] and len(requests) == 1
    now[0] += 3601
    assert not board.read()["cached"] and len(requests) == 2


def test_actor_timeout_has_backoff_and_no_live_claim(tmp_path):
    attempts = []
    secret = tmp_path / "token"
    secret.write_text("test")

    def fail(*args, **kwargs):
        attempts.append(1)
        raise httpx.ReadTimeout("Timeout")

    board = TenderBoard(secret, fail)
    assert board.read() is None and board.read() is None
    assert len(attempts) == 1
    assert TenderBoard(tmp_path / "missing", fail).read() is None


@pytest.mark.parametrize(("request_name", "title"), [
    ("Cho tôi agent để automate nhập liệu", "Nhập liệu"),
    ("Create an Invoice Review agent", "Invoice Review"),
    ("Quote Tracker", "Quote Tracker"),
    ("123456", "Task Tracker"),
])
def test_short_names(request_name, title):
    assert project_title(request_name, "en") == title
