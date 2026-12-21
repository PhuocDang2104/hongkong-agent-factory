"""Scoped PostgreSQL records and immutable, masked evidence objects."""
import hashlib
import json
import math
import os
import re
import unicodedata
from datetime import timedelta
from functools import lru_cache
from pathlib import Path
from typing import Protocol
from uuid import uuid4

from botocore.exceptions import ClientError

from factory.domain.errors import require

LAYERS = {"enterprise", "business", "operational", "factory", "memory"}
MODEL = "atoms-local-token-trigram-256-v1"
SECRET = re.compile(
    r"(?i)(?:\b(?:authorization|set-cookie|cookie|password|passwd|api[-_ ]?key|access[-_ ]?token|"
    r"refresh[-_ ]?token|secret|mật khẩu|số tài khoản|cccd|account number)\b['\"]?\s*[:=]\s*[^\n]+|"
    r"\b(?:bearer\s+|sk-)[\w.-]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?<!\w)\+?(?:\d[ .-]?){9,19}(?!\w))"
)


def mask(value: str) -> str:
    """Discard raw identifiers, token-bearing URL fragments and credential lines locally."""
    return SECRET.sub("[masked]", re.sub(r"(https?://[^?#\s]+)[?#]\S*", r"\1", value)).replace("\0", "")


def identity(conn, scope: dict) -> str:
    row = conn.execute("SELECT kg_scope() AS value").fetchone()
    values = [scope[k] for k in ("tenant", "team", "user", "role")]
    require(row["value"] and json.loads(row["value"]) == values, "SCOPE_MISMATCH")
    return hashlib.sha256(row["value"].encode()).hexdigest()


def text_tokens(value: str) -> str:
    norm = unicodedata.normalize("NFKD", value.lower().replace("đ", "d"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in norm if not unicodedata.combining(c))))


def embedding(value: str) -> str:
    """Small reproducible bilingual feature vector. No cloud inference or model downloads."""
    normalized = text_tokens(value)
    aliases = {
        "nha cung cap": "supplier", "rui ro": "risk", "thu dien tu": "email",
        "nhac": "reminder", "benh vien": "hospital", "ban tin": "digest",
        "tai lieu": "document", "hop dong": "contract", "ky": "sign", "tien do": "status",
    }
    for phrase, alias in aliases.items():
        normalized = re.sub(r"\b" + phrase + r"\b", alias, normalized)
    result = [0.0] * 256
    for token in normalized.split():
        features = [token] + [token[i:i + 3] for i in range(len(token) - 2)]
        for i, part in enumerate(features):
            idx, sign = hashlib.blake2b(part.encode(), digest_size=2).digest()
            result[idx] += (1 if sign < 128 else -1) * (2 if not i else .5)
    norm = math.hypot(*result) or 1
    return "[" + ",".join(f"{x/norm:.7f}" for x in result) + "]"


def node(conn, kind, ref, label=None, version=None, description="", required=(), valid_until=None):
    ref = str(ref)
    key = f"{kind}:{ref}"
    require(len(key) <= 400 and not re.search(r"[\x00-\x1f]", ref), "BAD_REFERENCE", 400)
    version = str(version or (ref.rsplit("@", 1)[1] if "@" in ref else "1"))
    conn.execute(
        """INSERT INTO kg_node (id,kind,label,version,description,required,valid_until)
           VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (scope,id) DO NOTHING""",
        (key, kind, mask(str(label or ref))[:200], version, mask(description)[:480],
         sorted(set(required)), valid_until),
    )
    return key


def link(conn, src, rel, dst):
    conn.execute(
        "INSERT INTO kg_edge(src,rel,dst) VALUES (%s,%s,%s) ON CONFLICT (scope,src,rel,dst) DO NOTHING",
        (src, rel, dst),
    )


def chunks(conn, key, value):
    clean = mask(value)
    for start in range(0, len(clean), 800):
        conn.execute(
            """INSERT INTO kg_chunk (id,part,masked_text,model) VALUES (%s,%s,%s,%s)
               ON CONFLICT DO NOTHING""",
            (key, start // 800, clean[start:start+800], MODEL),
        )


def ingest(conn, scope, *, layer: str, source: str, record_key: str, version: str,
           text: str = "", location: str = "", reference_only: bool = False,
           observed_at=None, valid_until=None, required=None, ref=None, store=None,
           fixture_valid_until=None) -> dict:
    """A duplicate source revision cannot replace the original or bypass a tombstone."""
    prefix = identity(conn, scope)
    required = sorted(set(required or ()))
    require("*" in scope["permissions"] or set(required) <= set(scope["permissions"]))
    require(not conn.execute("SELECT 1 FROM kg_deny WHERE tool=ANY(%s::text[])", (required,)).fetchone())
    require(layer in LAYERS, "UNKNOWN_CONTEXT_LAYER", 400)
    source, record_key, location = [mask(str(x))[:240] for x in (source, record_key, location)]
    require(source and record_key and 0 < len(str(version)) <= 96, "BAD_REFERENCE", 400)
    name = mask(str(ref or f"{layer}:{source}:{record_key}@{version}"))
    require(isinstance(text, str) and len(text) <= 64000, "INVALID_CONTENT_SIZE", 413)
    key = node(conn, "Source", name, record_key, mask(str(version)), source, required, valid_until)
    value = "" if reference_only else mask(text)[:64000]
    digest = hashlib.sha256(value.encode()).hexdigest() if value else None
    artifact_id = object_key = object_version = None
    if value and not conn.execute("SELECT 1 FROM kg_document WHERE id=%s", (key,)).fetchone():
        # Only publish a verified, immutable object version. Failed SQL transactions
        # leave private, unreferenced versions for the worker's grace-period sweep.
        artifact_id = uuid4()
        object_key = f"{prefix}/{artifact_id}"
        object_version = (store or objects()).write(object_key, value.encode(), digest)
    created = conn.execute(
        """INSERT INTO kg_document(id,layer,source,record_key,location,observed_at,
                                    reference_only,digest,artifact_id,object_key,object_version,
                                    fixture_valid_until)
           VALUES (%s,%s,%s,%s,%s,coalesce(%s::timestamptz,clock_timestamp()),%s,%s,
                   %s,%s,%s,%s)
           ON CONFLICT DO NOTHING RETURNING id""",
        (key, layer, source, record_key, location, observed_at, reference_only, digest,
         artifact_id, object_key, object_version, fixture_valid_until),
    ).fetchone()
    if created:
        if value:
            chunks(conn, key, value)
        link(conn, node(conn, "Context", layer), "CONTAINS", key)
    row = conn.execute(
        """SELECT d.digest,d.reference_only,d.artifact_id,d.observed_at,n.required,n.retired,
                  d.source,d.location,d.record_key,d.layer,n.version
           FROM kg_document d JOIN kg_node n USING(scope,id) WHERE id=%s""", (key,),
    ).fetchone()
    require(not row["retired"] and row["reference_only"] == reference_only and row["digest"] == digest
            and (row["source"],row["location"],row["record_key"],row["layer"],row["version"]) ==
                (source,location,record_key,layer,mask(str(version)))
            and row["required"] == required, "SOURCE_VERSION_CONFLICT", 409)
    return {"id": key, "source": source, "record_key": record_key, "version": row["version"],
            "location": location, "observed_at": row["observed_at"].isoformat(),
            "artifact_id": str(row["artifact_id"]) if row["artifact_id"] else None}


class ObjectStore(Protocol):
    def write(self, key: str, body: bytes, digest: str) -> str: ...
    def read(self, key: str, version: str) -> bytes: ...
    def remove(self, key: str, version: str) -> None: ...


class S3Store:
    def __init__(self):
        import boto3
        from botocore.config import Config
        self.bucket = os.environ["S3_BUCKET"]
        self.s3 = boto3.client(
            "s3", endpoint_url=os.environ["S3_ENDPOINT"], region_name="us-east-1",
            aws_access_key_id=os.environ["S3_ACCESS_KEY"],
            aws_secret_access_key=Path(os.environ["S3_SECRET_KEY_FILE"]).read_text().strip(),
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"},
                          connect_timeout=2, read_timeout=3, retries={"max_attempts": 1}),
        )
        try:
            self.s3.head_bucket(Bucket=self.bucket)
        except ClientError as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] != 404:
                raise
            self.s3.create_bucket(Bucket=self.bucket)
        if self.s3.get_bucket_versioning(Bucket=self.bucket).get("Status") != "Enabled":
            self.s3.put_bucket_versioning(Bucket=self.bucket, VersioningConfiguration={"Status": "Enabled"})

    def write(self, key: str, body: bytes, digest: str) -> str:
        # A worker may have lost its acknowledgement after the object commit.
        try:
            latest = self.s3.head_object(Bucket=self.bucket, Key=key)
            version = latest["VersionId"]
        except ClientError as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] != 404:
                raise
            version = self.s3.put_object(
                Bucket=self.bucket, Key=key, Body=body, Metadata={"sha256": digest},
            )["VersionId"]
        require(bool(version) and version != "null", "OBJECT_NOT_VERSIONED", 503)
        require(hashlib.sha256(self.read(key, version)).hexdigest() == digest, "DIGEST_MISMATCH", 409)
        return version

    def read(self, key: str, version: str) -> bytes:
        obj = self.s3.get_object(Bucket=self.bucket, Key=key, VersionId=version)
        try:
            return obj["Body"].read(64001 * 4)
        finally:
            obj["Body"].close()

    def remove(self, key: str, version: str) -> None:
        self.s3.delete_object(Bucket=self.bucket, Key=key, VersionId=version)

    def sweep(self, prefix: str, linked: set[tuple[str, str]], now) -> int:
        # Reclaim unreferenced versions after a grace period for transactions in flight.
        count = 0
        for page in self.s3.get_paginator("list_object_versions").paginate(Bucket=self.bucket, Prefix=prefix):
            for obj in page.get("Versions", []):
                if ((obj["Key"], obj["VersionId"]) not in linked
                        and obj["LastModified"] + timedelta(hours=1) < now):
                    self.remove(obj["Key"], obj["VersionId"])
                    count += 1
        return count


@lru_cache(maxsize=1)
def objects():
    return S3Store()


# Apply the same eligibility check to retrieval, artifact reads, counts and every graph hop.
DENIED = """EXISTS (SELECT 1 FROM kg_deny d
                    WHERE d.tool=ANY(n.required) OR 'Tool:'||d.tool=n.id
                       OR EXISTS (SELECT 1 FROM kg_edge e WHERE e.src=n.id
                                  AND e.rel='REQUIRES' AND e.dst='Tool:'||d.tool))"""
VISIBLE = """NOT n.retired AND (n.valid_until IS NULL OR n.valid_until > clock_timestamp())
             AND ('*'=ANY(%s::text[]) OR n.required <@ %s::text[])
             AND NOT """ + DENIED + """
             AND NOT EXISTS (SELECT 1 FROM kg_document x
                             WHERE x.id=n.id AND (x.retain_until<=clock_timestamp()
                                                  OR x.observed_at>clock_timestamp()))"""


def grants(scope):
    perms = list(scope["permissions"])
    return (perms, perms)


def artifact(conn, scope, artifact_id, store: ObjectStore | None = None) -> bytes | None:
    identity(conn, scope)
    row = conn.execute(
        """SELECT d.object_key,d.object_version,d.digest FROM kg_document d JOIN kg_node n USING(scope,id)
           WHERE d.artifact_id::text=%s AND d.object_version IS NOT NULL AND NOT d.reference_only AND """
        + VISIBLE + " FOR SHARE OF n,d", (str(artifact_id), *grants(scope)),
    ).fetchone()
    if not row:
        return None
    body = (store or objects()).read(row["object_key"], row["object_version"])
    require(hashlib.sha256(body).hexdigest() == row["digest"], "DIGEST_MISMATCH", 409)
    return body
