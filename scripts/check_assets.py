from pathlib import Path
from hashlib import sha256
import json
import struct
import sys

root = Path("frontend/public/office")
files = []
for folder in (
    root,
    Path("assets/three"),
    Path("assets/blender"),
    Path("assets/pixel"),
):
    for file in sorted(folder.rglob("*")):
        if file.suffix not in (".glb", ".json", ".png", ".py", ".blend"):
            continue
        raw = file.read_bytes()
        if file.suffix == ".glb":
            assert raw.startswith(b"glTF") and len(raw) <= 8000000
            data = json.loads(raw[20 : 20 + struct.unpack("<I", raw[12:16])[0]])
            assert data.get("animations") and len(data.get("skins", [])) == 4
            assert not any(
                "uri" in entry
                for k in ["buffers", "images"]
                for entry in data.get(k, [])
            )
            assert {n.get("name") for n in data["nodes"]} >= set(
                ["desk.cam", "desk.muc", "desk.bong", "desk.com"]
            )
        if file.name == "actors.png":
            assert struct.unpack(">II", raw[16:24]) == (128, 192)
        if file.name == "tiles.png":
            assert struct.unpack(">II", raw[16:24]) == (640, 320)
        files.append(
            {"path": str(file), "sha256": sha256(raw).hexdigest(), "bytes": len(raw)}
        )
assert len(list(root.rglob("theme.json"))) == 4
assert len(list(Path("assets/three").glob("*.glb"))) == 2
report = {
    "source": "assets/pixel/draw.py and assets/blender/export.py",
    "author": "AI Factory",
    "date": "2026-12-16",
    "license": "Original project assets",
    "changes": "Generated from procedural meshes and pixel primitives",
    "files": files,
}
file = Path("assets/manifest.json")
if "--write" in sys.argv:
    file.write_text(json.dumps(report, indent=2) + "\n")
else:
    assert json.loads(file.read_text()) == report
print("Verified", len(files), "art files")
