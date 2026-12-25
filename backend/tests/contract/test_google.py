from time import time

import httpx
import pytest
from fastapi.testclient import TestClient
from joserfc import jwt
from joserfc.jwk import RSAKey

from factory.adapters.identity.google import JWKS, GoogleIdentity
from factory.application.ports.studio import PROCUREMENT
from factory.bootstrap import google_sign_in
from factory.entrypoints.atomix import app
from factory.entrypoints.shared import CHALLENGE

CLIENT = "123456789-synthetic.apps.googleusercontent.com"
HEADERS = {"X-Atoms-Client": "studio"}
URL = "/api/v1/studio/google"
SESSION = "__Host-atoms-procurement"
KEY = RSAKey.generate_key(auto_kid=True)


class Workspace:
    def __init__(self):
        self.issued = []

    def issue(self, username, sandbox):
        self.issued.append((username, sandbox))
        return "test-session"


def signed(nonce, key=KEY, **changes):
    claims = dict(iss="https://accounts.google.com", sub="sample-id", aud=CLIENT, nonce=nonce,
                  iat=int(time()), exp=int(time()) + 120, name="Alex Sample", email="alex@sample.invalid")
    return jwt.encode({"alg": "RS256", "kid": KEY.kid}, {**claims, **changes}, key)


@pytest.fixture
def browser(monkeypatch):
    async def public_keys(self, url):
        assert url == JWKS
        return httpx.Response(200, request=httpx.Request("GET", url), json={"keys": [KEY.as_dict(private=False)]},
                              headers={"Cache-Control": "public, max-age=180"})

    monkeypatch.setattr(httpx.AsyncClient, "get", public_keys)
    monkeypatch.setattr(app.state, "studio", Workspace(), raising=False)
    monkeypatch.setattr(app.state, "google", GoogleIdentity(CLIENT), raising=False)
    # No context manager. The real lifespan needs database secrets.
    return TestClient(app, base_url="https://atoms.invalid", headers=HEADERS)


def challenge(browser):
    response = browser.get(URL)
    assert response.json()["clientId"] == CLIENT
    assert response.headers["cache-control"] == "no-store"
    return response.json()["nonce"]


def test_google_opens_the_shared_demo_workspace_once(browser):
    token = signed(challenge(browser))
    binding = browser.cookies[CHALLENGE]
    login = browser.post(URL, json={"credential": token})
    assert login.json() == {"username": PROCUREMENT, "name": "Alex Sample"}
    assert app.state.studio.issued == [(PROCUREMENT, None)]
    cookies = login.headers.get_list("set-cookie")
    assert all(flag in cookies[0] for flag in (SESSION, "HttpOnly", "Secure", "SameSite=strict", "Max-Age=2592000"))
    assert browser.cookies[SESSION] == "test-session" and CHALLENGE not in browser.cookies
    # The same browser needs a new challenge for another attempt.
    assert browser.post(URL, json={"credential": token}).status_code == 401
    assert binding not in login.text and "alex@sample.invalid" not in login.text


def test_credential_is_bound_to_the_browser_that_started(browser):
    token = signed(challenge(browser))
    browser.cookies.clear()
    challenge(browser)
    assert browser.post(URL, json={"credential": token}).status_code == 401
    assert app.state.studio.issued == []


@pytest.mark.parametrize("changes", [
    {"iss": "other"}, {"exp": 1}, {"iat": 4102444800}, {"aud": "other"}, {"azp": "other"},
    {"nonce": "expired"}, {"sub": ""}, {"sub": None},
])
def test_wrong_claims_are_rejected(browser, changes):
    token = signed(**({"nonce": challenge(browser)} | changes))
    assert browser.post(URL, json={"credential": token}).status_code == 401
    assert app.state.studio.issued == [] and SESSION not in browser.cookies


def test_other_signers_and_malformed_input_are_rejected(browser):
    nonce = challenge(browser)
    forged = signed(nonce, RSAKey.generate_key(parameters={"kid": KEY.kid}))
    for value, code in [(forged, 401), ("a.b.c", 401), ("invalid-credential", 401), (123456, 422), ("x" * 8193, 422)]:
        response = browser.post(URL, json={"credential": value})
        assert response.status_code == code and str(value) not in response.text
    assert app.state.studio.issued == []


def test_other_sites_cannot_start_or_finish_sign_in(browser):
    token = signed(challenge(browser))
    for headers in ({"X-Atoms-Client": "other"}, {"Sec-Fetch-Site": "cross-site"}):
        assert browser.get(URL, headers=headers).status_code == 403
        assert browser.post(URL, json={"credential": token}, headers=headers).status_code == 403
    assert app.state.studio.issued == []


def test_unreachable_keys_do_not_sign_anyone_in(browser, monkeypatch):
    async def failed(self, url):
        raise httpx.ConnectError("unavailable")

    token = signed(challenge(browser))
    monkeypatch.setattr(httpx.AsyncClient, "get", failed)
    assert browser.post(URL, json={"credential": token}).status_code == 503
    assert app.state.studio.issued == []


def test_google_stays_off_without_a_client_id(browser, monkeypatch):
    monkeypatch.delenv("ATOMS_GOOGLE_CLIENT_ID", raising=False)
    assert google_sign_in() is None
    monkeypatch.setattr(app.state, "google", None)
    assert browser.get(URL).status_code == 404
    assert browser.post(URL, json={"credential": "sample"}).status_code == 404
    monkeypatch.setenv("ATOMS_GOOGLE_CLIENT_ID", "GOCSPX-not-a-client-id")
    with pytest.raises(ValueError):
        google_sign_in()
    monkeypatch.setenv("ATOMS_GOOGLE_CLIENT_ID", CLIENT)
    assert google_sign_in().client_id == CLIENT
