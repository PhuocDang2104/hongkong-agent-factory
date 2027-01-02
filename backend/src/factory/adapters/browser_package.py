"""Build a deterministic unpacked MV3 download using an explicit list of source files."""
import json
import os
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

PUBLIC_HOSTS = frozenset({
    os.getenv("ATOMS_STUDIO_HOST", "studio.example.invalid"),
    os.getenv("ATOMS_ALT_HOST", "alternate.example.invalid"),
})
FILES = ("manifest.json", "worker.js", "bridge.js", "page.js", "direct.js", "direct-worker.js", "execution.js",
         "consent.js", "accessibility.js", "settle.js", "surfaces.js", "frames.js", "mapping.js",
         "watch.js", "fields.js", "popup.html", "popup.css", "popup.js")


@lru_cache(maxsize=3)
def extension_archive(public_host: str | None = None):
    if public_host is not None and public_host not in PUBLIC_HOSTS:
        raise ValueError("UNKNOWN_STUDIO")
    folder = Path(__file__).with_name("recorder_extension")
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        for name in FILES:
            data = (folder / name).read_bytes()
            if public_host and name == "manifest.json":
                manifest = json.loads(data)
                matches = [f"https://{public_host}/*"]
                manifest["host_permissions"] = matches
                manifest["content_scripts"][0]["matches"] = matches
                manifest["version"] = "2.5.0"
                data = json.dumps(manifest, indent=2).encode()
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
    return output.getvalue()
