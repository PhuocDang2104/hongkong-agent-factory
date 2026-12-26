"""Publish only the ATOMIX host through Minute. Keep other configuration in memory."""

import fcntl
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

HOST = os.environ["ATOMIX_SITE"].encode("ascii")
if not re.fullmatch(rb"[a-z0-9.-]+", HOST):
    raise SystemExit("Invalid legacy hostname")
FILE = Path("/opt/minute/minute/infra/Caddyfile")
TEMPLATE = Path("infra/atomix/Atomix.Caddyfile").read_bytes().strip().replace(b"ATOMIX_SITE", HOST)


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def proxy(*args, payload=None):
    result = subprocess.run(
        ["docker", "exec", "-i", "minute_caddy", *args],
        input=payload if payload is not None else b"",
        capture_output=True,
        timeout=40,
    )
    require(result.returncode == 0, "Minute Caddy operation failed at " + args[0])
    return result.stdout


def config(content, validate=False):
    params = ["caddy", "adapt", "--config", "-", "--adapter", "caddyfile"]
    if validate:
        params.append("--validate")
    return json.loads(proxy(*params, payload=content))


def active():
    return json.loads(proxy("wget", "-qO-", "http://127.0.0.1:2019/config/"))


def block(name):
    require(
        re.fullmatch(r"atomix-web-[a-f0-9]{12}", name), "Unexpected published target"
    )
    return b"\n" + TEMPLATE.replace(b"ATOMIX_UPSTREAM", name.encode("ascii")) + b"\n"


def stage(current, previous, new):
    if not previous:
        require(
            HOST not in current and b"BEGIN ATOMIX" not in current,
            "Name already assigned",
        )
        return current + block(new)
    expected = block(previous)
    require(
        current.count(expected) == 1 and current.count(HOST) == 1,
        "Existing site changed",
    )
    return current.replace(expected, block(new) if new else b"", 1)


def update(previous, new):
    with os.fdopen(os.open(FILE, os.O_RDWR | os.O_NOFOLLOW), "r+b", buffering=0) as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        meta = os.fstat(f.fileno())
        require(
            stat.S_ISREG(meta.st_mode) and meta.st_uid == 0,
            "Unexpected configuration owner",
        )
        original = f.read()
        require(
            proxy("cat", "/etc/caddy/Caddyfile") == original, "Different mounted file"
        )
        existing = config(original)
        require(active() == existing, "Pending changes in Minute")
        updated = stage(original, previous, new)
        parsed = config(updated, validate=True)
        if updated == original:
            print("Existing ATOMIX site verified")
            return
        require(
            active() == existing and FILE.read_bytes() == original,
            "Concurrent Minute change",
        )
        require(FILE.stat().st_ino == meta.st_ino, "Bind mount changed")

        def write(content):
            # Keep the bind-mounted inode. The change is either a suffix or a fixed-size block.
            f.seek(0)
            before = f.read()
            require(before in (original, updated), "Unexpected concurrent modification")
            if content.startswith(before):
                part = content[len(before) :]
                require(f.write(part) == len(part), "Incomplete site append")
            elif len(before) == len(content):
                label = b"# BEGIN ATOMIX STUDIO"
                offset = before.index(label)
                end = before.index(b"# END ATOMIX STUDIO")
                f.seek(offset)
                require(
                    f.write(content[offset:end]) == end - offset,
                    "Incomplete ATOMIX block",
                )
            elif before.startswith(content):
                f.truncate(len(content))
            else:
                raise SystemExit("Refusing to edit outside the ATOMIX site")
            os.fsync(f.fileno())

        def reload():
            proxy(
                "caddy",
                "reload",
                "--config",
                "/etc/caddy/Caddyfile",
                "--adapter",
                "caddyfile",
            )

        try:
            write(updated)
            reload()
            require(active() == parsed, "Minute did not load the candidate")
        except BaseException:
            if FILE.read_bytes() == updated and active() in (parsed, existing):
                write(original)
                if active() != existing:
                    reload()
            raise
        print("ATOMIX route applied. Active config matched the validated candidate.")


if __name__ == "__main__":
    update(*sys.argv[1:3])
