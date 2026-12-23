"""Build a deterministic unpacked MV3 download using an explicit list of source files."""
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

FILES = ("manifest.json", "worker.js", "bridge.js", "page.js", "popup.html", "popup.css", "popup.js")


@lru_cache(maxsize=1)
def extension_archive():
    folder = Path(__file__).with_name("recorder_extension")
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        for name in FILES:
            archive.writestr(ZipInfo(name), (folder / name).read_bytes(), compress_type=ZIP_DEFLATED)
    return output.getvalue()
