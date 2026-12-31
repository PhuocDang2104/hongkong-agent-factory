import os
from pathlib import Path
from urllib.parse import urlsplit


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
