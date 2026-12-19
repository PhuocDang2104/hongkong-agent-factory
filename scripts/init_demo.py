import os
from pathlib import Path
import secrets

root = Path("/srv/ai-factory")
assert Path("/etc/machine-id").is_file() and (root / "trust").is_file()
directory = Path(os.environ["SECRET_DIR"])
assert directory.parent == root / "qa"
directory.mkdir(mode=0o700, exist_ok=True)
for name in ("admin", "api.pass", "worker.pass", "migrate.pass", "client", "session"):
    file = directory / name
    if not file.exists():
        file.write_text(secrets.token_hex(32))
    file.chmod(0o444)
    if name.endswith(".pass"):
        role = name.split(".")[0]
        url = directory / (role + "url")
        if not url.exists():
            url.write_text(
                f"postgresql+psycopg://af_{role}:{file.read_text()}@db/factory"
            )
        url.chmod(0o444)
