"""Verify Google Identity Services credentials using only Google's published keys."""

import asyncio
import re
import time

import httpx
from joserfc import jwt
from joserfc.errors import JoseError
from joserfc.jwk import KeySet

from factory.application.ports.identity import IdentityUnavailable

JWKS = "https://www.googleapis.com/oauth2/v3/certs"


class GoogleIdentity:
    def __init__(self, client_id: str):
        self.client_id = client_id
        self.keys: KeySet | None = None
        self.refresh_after = 0.0
        self.lock = asyncio.Lock()

    async def _keys(self) -> KeySet:
        async with self.lock:
            if time.monotonic() < self.refresh_after:
                if self.keys is None:
                    raise IdentityUnavailable
                return self.keys
            try:
                async with httpx.AsyncClient(timeout=4, trust_env=False) as client:
                    response = await client.get(JWKS)
                    response.raise_for_status()
                keys = KeySet.import_key_set(response.json())
                age = re.search(r"\bmax-age=(\d+)", response.headers.get("cache-control", ""), re.I)
                ttl = int(age[1]) if age else 300
                ttl -= int(response.headers.get("age", "0"))
            except (httpx.HTTPError, JoseError, ValueError, KeyError, TypeError) as exc:
                self.keys = None
                self.refresh_after = time.monotonic() + 10
                raise IdentityUnavailable from exc
            self.keys = keys
            self.refresh_after = time.monotonic() + max(0, min(ttl, 3600))
            return keys

    async def verify(self, credential: str, nonce: str) -> tuple[str, str] | None:
        keys = await self._keys()
        try:
            claims = jwt.decode(credential, keys, algorithms=["RS256"]).claims
            jwt.JWTClaimsRegistry(
                exp={"essential": True},
                iat={"essential": True},
                iss={"essential": True, "values": ["https://accounts.google.com", "accounts.google.com"]},
                sub={"essential": True},
            ).validate(claims)
        except (JoseError, ValueError, TypeError, KeyError, OverflowError):
            return None
        if (
            claims.get("nonce") != nonce
            or claims.get("aud") != self.client_id
            or claims.get("azp", self.client_id) != self.client_id
            or not isinstance(claims["sub"], str)
            or not 0 < len(claims["sub"]) <= 255
        ):
            return None
        name = claims.get("name")
        return claims["sub"], name.strip()[:80] if isinstance(name, str) and name.strip() else "Google user"
