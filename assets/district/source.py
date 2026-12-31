"""Acquire the individual licensed assets in the isolated ATOMS build cache."""

from pathlib import Path
from urllib.request import urlopen, Request
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor
import json, hashlib, re, time

cdn = "https://dl.polyhaven.org/file/ph-assets/"
raw = "https://raw.githubusercontent.com/"


def fetch(file, url):
    p = Path(file)
    if not p.exists():
        p.parent.mkdir(exist_ok=True, parents=True)
        for attempt in range(2):
            try:
                with urlopen(
                    Request(
                        url,
                        headers={
                            "User-Agent": "ATOMIX/1.0 (office demo asset preparation)"
                        },
                    ),
                    timeout=42,
                ) as r:
                    assert urlparse(r.url).scheme == "https"
                    content = r.read(180000000)
                    assert len(
                        content
                    ) < 180000000 and not content.lstrip().lower().startswith(
                        b"<!doctype"
                    )
                    p.write_bytes(content)
                    break
            except Exception as err:
                if attempt:
                    raise err
                time.sleep(1)
    return p


def model(name):
    link = cdn + f"Models/gltf/1k/{name}/"
    path = name + "/" + name + "_1k.gltf"
    doc = json.loads(fetch(path, link + name + "_1k.gltf").read_bytes())
    print(
        name,
        len(doc["meshes"]),
        sum(
            doc["accessors"][p["indices"]]["count"] // 3
            for m in doc["meshes"]
            for p in m["primitives"]
        ),
        "triangles",
    )
    uris = [item["uri"] for item in doc.get("images", []) + doc["buffers"]]
    meta = json.loads(
        fetch(
            name + "/files.json", "https://api.polyhaven.com/files/" + name
        ).read_bytes()
    )
    info = meta["gltf"]["1k"]["gltf"]["include"]
    for channel in ("leaves_alpha", "Alpha"):
        if channel in meta:
            entry = meta[channel]["1k"]["png"]
            assert entry["url"].startswith(cdn)
            alpha = fetch(name + "/alpha.png", entry["url"])
            assert hashlib.md5(alpha.read_bytes()).hexdigest() == entry["md5"]
    for uri in uris:
        assert (
            re.fullmatch("[a-zA-Z0-9_./-]+", uri)
            and not uri.startswith("/")
            and ".." not in uri
        ), uri[:80]
        entry = info[uri]
        assert entry["url"].startswith(cdn)
        blob = fetch(name + "/" + uri, entry["url"])
        assert hashlib.md5(blob.read_bytes()).hexdigest() == entry["md5"]
    return path


def acquire(asset):
    if isinstance(asset, tuple):
        name, path = asset
        fetch(name, path)
    else:
        model(asset)
        name = asset
    print("Acquired", name)


sources = [
    ("docklands.hdr", cdn + "HDRIs/hdr/1k/docklands_02_1k.hdr"),
    ("sky.hdr", cdn + "HDRIs/hdr/2k/kloppenheim_06_puresky_2k.hdr"),
    (
        "car.glb",
        raw
        + "KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb",
    ),
    (
        "base.obj",
        raw + "makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj",
    ),
    "tree_small_02",
    "potted_plant_01",
    "potted_plant_04",
    "modern_arm_chair_01",
    "shrub_04",
]
for name in (
    "Asphalt026A",
    "PavingStones092",
    "Wood049",
    "Concrete034",
    "Carpet016",
    "Metal032",
):
    sources.append((name + ".zip", f"https://ambientcg.com/get?file={name}_1K-JPG.zip"))
with ThreadPoolExecutor(4) as pool:
    list(pool.map(acquire, sources))
for p in sorted(Path().glob("*")):
    if p.is_file():
        print(p, p.stat().st_size, hashlib.sha256(p.read_bytes()).hexdigest()[:12])
