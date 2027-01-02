"""Pseudonyms are comparisons, not credentials. Only a named local operation may unpack a cell."""
from collections import OrderedDict
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from hashlib import sha256
import re
import secrets
from threading import Lock
from time import monotonic

import factory.domain.privacy as policy

ALIAS = re.compile(r"\[([A-Z]+)_[A-Z]{12}\]")
_CURRENT = ContextVar("privacy_scope", default=None)
_DETECT = ContextVar("local_detector", default=None)
_LIMIT = 4096


@dataclass(frozen=True, slots=True)
class Principal:
    owner: str
    workflow: str
    run: str


@dataclass(frozen=True, slots=True)
class Grant:
    principal: Principal
    tool: str
    column: str


@dataclass(repr=False)
class Vault:
    """One-way aliases for chat. Raw material exists only inside a trusted connector invocation."""
    principal: Principal
    grant: Grant | None = None
    expires: float = field(default_factory=lambda: monotonic() + 1800)
    _aliases: dict = field(default_factory=dict, init=False)
    _cells: dict = field(default_factory=dict, init=False)
    _salt: bytes = field(default_factory=lambda: secrets.token_bytes(32), init=False)
    _lock: Lock = field(default_factory=Lock, init=False)

    def alias(self, kind, raw):
        if kind == "SECRET":
            return "[masked]"
        key = sha256(self._salt + kind.encode() + b"\0" + policy.canonical(kind, raw).encode()).digest()
        with self._lock:
            if monotonic() >= self.expires:
                raise ValueError("PRIVACY_SCOPE_EXPIRED")
            if key not in self._aliases:
                if len(self._aliases) >= _LIMIT:
                    raise ValueError("PRIVACY_SCOPE_LIMIT")
                suffix = "".join(secrets.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ") for _ in range(12))
                self._aliases[key] = f"[{kind}_{suffix}]"
            return self._aliases[key]

    def seal(self, column, value, *, hint=""):
        """Bind the full original cell to its column. User-provided tokens are never resolved."""
        if value is None or not isinstance(value, (str, int, float)) or isinstance(value, bool):
            return value
        text = str(value)
        protected = policy.protect_text(text, field=hint or column, replace=self.alias)
        if text == protected:
            return value
        if (self.grant and self.grant.column == column and ALIAS.search(protected)
                and not ALIAS.search(text) and "[masked]" not in protected):
            # An ordinal disambiguates equivalent spellings. It cannot be submitted by the model.
            self._cells[column, protected, len(self._cells)] = value
        return protected

    def consume(self, grant, column, sealed, index):
        if (grant != self.grant or grant.principal != self.principal or grant.tool != "sheet.lookup"
                or grant.column != column or monotonic() >= self.expires):
            raise PermissionError("PRIVATE_CELL_DENIED")
        try:
            return self._cells.pop((column, sealed, index))
        except KeyError:
            raise PermissionError("PRIVATE_CELL_DENIED") from None

    def close(self):
        with self._lock:
            self.expires = 0
            self._cells.clear()
            self._aliases.clear()


@contextmanager
def scope(vault=None):
    active = vault if vault is not None else Vault(Principal("", "", secrets.token_hex(12)))
    token = _CURRENT.set(active)
    try:
        yield active
    finally:
        _CURRENT.reset(token)
        if vault is None:
            active.close()


def detector():
    return _DETECT.get()


@contextmanager
def using_detector(detect):
    token = _DETECT.set(detect)
    try:
        yield
    finally:
        _DETECT.reset(token)


class PrivacyMiddleware:
    """The context follows async tasks and framework thread workers, with no default shared vault."""
    def __init__(self, app, detector):
        self.app = app
        self.detector = detector

    async def __call__(self, environ, receive, send):
        if environ["type"] not in {"http", "websocket"}:
            return await self.app(environ, receive, send)
        with using_detector(self.detector), scope():
            await self.app(environ, receive, send)


def current():
    return _CURRENT.get()


def protect_text(text: str, *, field: str = "") -> str:
    active = _CURRENT.get()
    return policy.protect_text(text, field=field, replace=active.alias if active else None)


def semantic(text: str, *, irreversible=False) -> str:
    """Run the local span model only on user content. Never pass protocol or tool schemas."""
    safe = policy.protect_text(text) if irreversible else protect_text(text)
    detect = detector()
    if not detect or not safe:
        return safe
    vault = None if irreversible else current()
    protected = [(m.start(), m.end()) for m in re.finditer(r"\[[\w-]+\]|https?://\S+", safe)]
    offset = 0
    parts, cursor = [], 0
    for start, end, kind in detect(safe):
        while offset < len(protected) and protected[offset][1] <= start:
            offset += 1
        if offset < len(protected) and protected[offset][0] < end:
            continue
        parts.append(safe[cursor:start])
        parts.append(vault.alias(kind, safe[start:end]) if vault else "[masked]")
        cursor = end
    return "".join([*parts, safe[cursor:]])


def private_rows(rows, columns=None, *, schema=()):
    """Generated code receives only protected projections, even during testing and repair."""
    def clean(vault):
        out = []
        for row in rows:
            kinds = policy.record_kinds(dict.fromkeys((*schema, *row)))
            out.append({k: vault.seal(k, v, hint="full name" if kinds[k] == "PERSON" else "")
                        for k, v in row.items() if columns is None or k in columns})
        return out
    if (active := _CURRENT.get()) is not None:
        return clean(active)
    with scope() as vault:
        return clean(vault)


def trusted_lookup(principal, grant, plan, rows, evidence, lookup):
    """Only the already-bound match tool may see its one key column. Its result is a row index."""
    from factory.domain.automation import match_row

    if not plan.match:
        return match_row(plan, rows, evidence, lookup)
    key = plan.match
    if (grant.principal != principal or grant.tool != "sheet.lookup" or grant.column != key
            or policy.field_kind(key) == "SECRET"):
        raise ValueError("PRIVATE_LOOKUP_DENIED")
    vault = Vault(principal, grant)
    try:
        projection = []
        for row in rows:
            original = row.get(key)
            if isinstance(original, str) and ALIAS.search(original):
                raise ValueError("INVALID_REFERENCE")
            value = vault.seal(key, original)
            if value != original:
                try:
                    value = vault.consume(grant, key, value, 0)
                except PermissionError:
                    raise ValueError("PRIVATE_LOOKUP_DENIED") from None
            projection.append({key: value})
        return match_row(plan, projection, evidence, lookup)
    finally:
        vault.close()


class Chats:
    """No original identifiers, chat text or documents stored in the alias index."""
    def __init__(self):
        self._threads = OrderedDict()
        self._lock = Lock()

    def get(self, session, thread):
        if not thread:
            return None
        key = (session, thread)
        with self._lock:
            current = self._threads.get(key)
            if current is None or monotonic() >= current.expires:
                current = Vault(Principal(str(session), thread, secrets.token_hex(12)))
                self._threads[key] = current
            self._threads.move_to_end(key)
            while len(self._threads) > 128:
                self._threads.popitem(last=False)
            return current
