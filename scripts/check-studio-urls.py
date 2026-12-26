"""Fail the VM release check on configured Studio addresses. Never log the matching content."""
from pathlib import Path
import os
import re
import subprocess
import sys


def addresses():
    hosts = [os.environ[name].lower() for name in ("ATOMS_STUDIO_HOST", "ATOMS_ALT_HOST", "ATOMS_SHEET_HOST")]
    for name in hosts.copy():
        for ip in re.findall(r"\b(?:\d{1,3}[-.]){3}\d{1,3}\b", name):
            hosts.extend([ip.replace("-", "."), ip.replace(".", "-")])
    return {host.encode() for host in hosts}


def check():
    deny = addresses()
    paths = subprocess.check_output(["git", "ls-files", "-z"]).split(b"\0")
    hits = 0
    for path in filter(None, paths):
        file = Path(os.fsdecode(path))
        if file.is_symlink():
            data = os.fsencode(os.readlink(file))
        else:
            data = file.read_bytes()
        normalized = (path + b"\n" + data).lower().replace(b"\0", b"").replace(b"\\.", b".")
        normalized = normalized.replace(b"%2e", b".").replace(b"%2d", b"-")
        if any(value in normalized for value in deny):
            hits += 1
            print("Configured Studio endpoint found in", "[path hidden]" if any(v in path.lower() for v in deny) else file)
    print(f"Checked {len(paths)-1} tracked paths for configured Studio addresses. Matches: {hits}")
    return int(hits != 0)


if __name__ == "__main__":
    sys.exit(check())
