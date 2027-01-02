import os
import re
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit


def workflow_release():
    """Only a production server with a pinned deployment may use its bundled capabilities."""
    release = os.getenv("ATOMS_WORKFLOW_RELEASE", "")
    if (os.getenv("ATOMS_LANGFUSE_ENVIRONMENT") == "production" and not os.getenv("ATOMS_QA_RELEASE")
            and re.fullmatch("[a-f0-9]{40}", release)):
        return release
    return ""


def release_ocr_build():
    release = workflow_release()
    return sha256(release.encode("ascii")).hexdigest() if release else ""


def verified_registers():
    return os.getenv("ATOMS_FACTORY_CONTRACT_V2", "0") == "1"


def secret(name):
    return Path(os.environ[name + "_FILE"]).read_text().strip()


def database_url():
    return secret("DATABASE_URL")


class Settings:
    def __init__(self):
        self.mode = os.environ["APP_MODE"]
        self.tenant = os.environ["TENANT_ID"]
        self.team = os.environ["TEAM_ID"]
        self.origin = os.environ["ORIGIN"]
        self.issuer = os.environ["OIDC_ISSUER"]
        self.model = os.getenv("MODEL_BACKEND", "rules")
        self.qa = self.mode == "test"
        if self.mode not in {"staging", "test"} or self.model not in {"rules", "qwen", "deepseek"}:
            raise ValueError("Unsupported environment")
        if self.qa:
            if self.origin != "http://localhost:8080" or self.issuer != "http://idp:9000":
                raise ValueError("Private QA only")
        elif any(urlsplit(x).scheme != "https" for x in (self.origin, self.issuer)):
            raise ValueError("TLS required")
        if self.model != "rules" and (not self.qa or os.getenv("AI_REGION") != "hk"):
            raise ValueError("Gateway not authorized")
        self.three = False
        if os.getenv("OFFICE_3D_ENABLED") == "true":
            import json
            from hashlib import sha256

            manifest = Path("/manifest.json").read_bytes()
            self.three = os.environ["MANIFEST_SHA"] == sha256(manifest).hexdigest() and any(
                f["path"].endswith(".glb") for f in json.loads(manifest)["files"]
            )
