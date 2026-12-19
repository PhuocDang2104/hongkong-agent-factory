"""Build the fitted clothing, heads and task chairs in Blender. Coordinates in metres."""

from pathlib import Path
from math import cos, sin, pi
import zipfile
import bpy
from mathutils import Vector

root = Path("/cache")
for zip_path in root.glob("*.zip"):
    with zipfile.ZipFile(zip_path) as archive:
        for channel in ("Color", "NormalGL", "Roughness", "AmbientOcclusion"):
            name = next(
                (f for f in archive.namelist() if f.endswith("_" + channel + ".jpg")),
                None,
            )
            if name:
                (root / (zip_path.stem + channel + ".jpg")).write_bytes(
                    archive.read(name)
                )

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.view_settings.view_transform = "AgX"
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 93
sky = bpy.data.images.load(str(root / "sky.hdr"))
sky.save_render(str(root / "blue.jpg"), scene=scene)
materials = {}
groups = {}


def mat(name, color, metal=0.0, roughness=0.62):
    item = bpy.data.materials.new(name)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    materials[name] = item


mat("skin", (0.55, 0.26, 0.16))
mat("hair", (0.031, 0.016, 0.011))
mat("eyes", (0.034, 0.021, 0.019))
mat("white", (0.84, 0.84, 0.79))
mat("cotton", (0.26, 0.42, 0.61))
mat("tailor", (0.037, 0.055, 0.079))
mat("shoe", (0.027, 0.017, 0.014), 0.17, 0.33)
mat("mesh", (0.056, 0.063, 0.069))
mat("polymer", (0.018, 0.019, 0.023), 0.05, 0.32)
mat("steel", (0.59, 0.61, 0.62), 0.87, 0.22)


def xyz(p):
    return (p[0], -p[2], p[1])


def assign(obj, key, material):
    obj.data.materials.append(materials[material])
    for poly in obj.data.polygons:
        poly.use_smooth = True
    groups.setdefault(key, []).append(obj)
    return obj


def geometry(key, material, verts, faces):
    data = bpy.data.meshes.new(key)
    data.from_pydata([xyz(p) for p in verts], [], faces)
    data.update()
    obj = bpy.data.objects.new(key, data)
    scene.collection.objects.link(obj)
    return assign(obj, key, material)


def oval(key, material, p, size, n=16):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=n, ring_count=max(6, n // 2), location=xyz(p)
    )
    o = bpy.context.object
    o.scale = (size[0], size[2], size[1])
    return assign(o, key, material)


def beam(key, material, a, b, w):
    a, b = Vector(xyz(a)), Vector(xyz(b))
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=12, radius=w, depth=(b - a).length, location=(a + b) / 2
    )
    obj = bpy.context.object
    obj.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    return assign(obj, key, material)


def loft(key, material, rings, n=20, pleat=0):
    verts = []
    for j, (y, x, z, w, d) in enumerate(rings):
        for i in range(n):
            t = 2 * pi * i / n
            f = 1 + pleat * (sin(t * 5 + j * 0.45) + 0.4 * sin(t * 9 - j))
            verts.append((x + w * cos(t) * f, y, z + d * sin(t) * f))
    faces = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a = j * n + i
            b = j * n + (i + 1) % n
            faces.append((a, a + n, b + n, b))
    faces.extend([tuple(range(n)), tuple(reversed(range(len(verts) - n, len(verts))))])
    return geometry(key, material, verts, faces)


def decimate(obj, ratio):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("Web topology", "DECIMATE")
    mod.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=mod.name)


# Use the CC0 MakeHuman hm08 face and neck only. Every body is fully clothed.
text = (root / "base.obj").read_text()
v = [list(map(float, l.split()[1:4])) for l in text.splitlines() if l.startswith("v ")]
assert "released as CC0" in text[:500]
head = []
for l in text.split("g body")[1].split("g helper")[0].splitlines():
    if not l.startswith("f "):
        continue
    face = [int(t.split("/")[0]) - 1 for t in l.split()[1:]]
    if all(v[i][1] > 5.79 and abs(v[i][0]) < 1.1 for i in face):
        head.append(face)
ids = sorted({i for f in head for i in f})
idx = {i: j for j, i in enumerate(ids)}
positions = [
    (v[i][0] * 0.126, (v[i][1] - 5.8) * 0.121, (v[i][2] - 0.38) * 0.125) for i in ids
]
decimate(geometry("Head", "skin", positions, [[idx[i] for i in f] for f in head]), 0.48)
for side in (-1, 1):
    x = 0.041 * side
    oval("Head", "white", (x, 0.164, 0.121), (0.019, 0.012, 0.015))
    oval("Head", "eyes", (x, 0.164, 0.135), (0.007, 0.008, 0.003))
    oval("Head", "hair", (x, 0.187, 0.126), (0.024, 0.004, 0.006))
    oval("Head", "hair", (0.093 * side, 0.203, 0.024), (0.014, 0.056, 0.064))
    oval("Long", "hair", (0.089 * side, 0.092, -0.016), (0.034, 0.147, 0.077))
oval("Head", "hair", (0, 0.244, 0.005), (0.106, 0.098, 0.123), 32)
oval("Head", "hair", (-0.034, 0.262, 0.079), (0.079, 0.05, 0.066), 24)
oval("Head", "hair", (0.052, 0.25, 0.078), (0.058, 0.044, 0.053), 24)
oval("Long", "hair", (0, 0.101, -0.079), (0.113, 0.151, 0.067), 24)
oval("Bun", "hair", (0, 0.23, -0.122), (0.069, 0.058, 0.067), 20)
for side in (-1, 1):
    x = 0.045 * side
    for i in range(18):

        def rim(t):
            return (
                x + 0.039 * cos(t),
                0.163 + 0.026 * sin(t),
                0.144 - 0.005 * side * cos(t),
            )

        beam("Specs", "polymer", rim(i * pi / 9), rim((i + 1) * pi / 9), 0.0025)
    beam(
        "Specs",
        "polymer",
        (0.081 * side, 0.17, 0.14),
        (0.104 * side, 0.154, 0.006),
        0.0028,
    )
beam("Specs", "polymer", (-0.011, 0.168, 0.146), (0.011, 0.168, 0.146), 0.0025)

loft(
    "Jacket",
    "cotton",
    [
        (0, 0, 0, 0.176, 0.12),
        (0.05, 0, 0, 0.173, 0.117),
        (0.078, 0, 0.003, 0.175, 0.114),
        (0.106, 0, 0.006, 0.164, 0.117),
        (0.12, 0, 0.01, 0.18, 0.124),
        (0.157, 0, 0.012, 0.161, 0.113),
        (0.3, 0, 0.014, 0.182, 0.119),
        (0.41, 0, 0.018, 0.208, 0.13),
        (0.501, 0, 0.012, 0.222, 0.105),
        (0.534, 0, 0.009, 0.162, 0.084),
        (0.56, 0, 0.012, 0.081, 0.064),
    ],
    28,
    0.019,
)
loft(
    "Jacket", "white", [(0.523, 0, 0.025, 0.091, 0.089), (0.577, 0, 0.02, 0.076, 0.074)]
)
for side in [-1, 1]:
    geometry(
        "Jacket",
        "white",
        [
            (0, 0.526, 0.135),
            (0.047 * side, 0.464, 0.158),
            (0.114 * side, 0.546, 0.077),
            (0.077 * side, 0.576, 0.055),
        ],
        [(0, 1, 2, 3), (3, 2, 1, 0)],
    )
for i in range(4):
    oval(
        "Jacket",
        "white",
        (0, 0.21 + i * 0.071, 0.134 + i * 0.006),
        (0.005, 0.005, 0.004),
        8,
    )
loft(
    "Arm",
    "cotton",
    [
        (-0.33, 0, 0, 0.049, 0.052),
        (-0.292, 0, 0.003, 0.055, 0.059),
        (-0.271, 0, -0.003, 0.051, 0.053),
        (-0.246, 0, 0, 0.059, 0.056),
        (-0.126, 0, 0, 0.064, 0.071),
        (-0.053, 0, 0, 0.076, 0.083),
        (0.014, 0, 0, 0.07, 0.072),
        (0.054, 0, 0, 0.048, 0.049),
        (0.062, 0, 0, 0.03, 0.03),
    ],
    16,
    0.023,
)
loft(
    "Sleeve",
    "cotton",
    [
        (-0.264, 0, 0, 0.04, 0.041),
        (-0.226, 0, 0, 0.044, 0.05),
        (-0.209, 0, 0, 0.044, 0.043),
        (-0.126, 0, 0, 0.054, 0.059),
        (-0.055, 0, 0, 0.057, 0.059),
        (-0.023, 0, 0, 0.053, 0.051),
        (0.017, 0, 0, 0.052, 0.056),
        (0.041, 0, 0, 0.032, 0.036),
    ],
    16,
    0.03,
)
beam("Sleeve", "white", (0, -0.277, 0), (0, -0.244, 0), 0.044)
oval("Sleeve", "skin", (0, -0.341, 0), (0.047, 0.087, 0.026))
for i in range(4):
    oval(
        "Sleeve",
        "skin",
        ((i - 1.5) * 0.021, -0.411 + 0.009 * abs(i - 1), 0.01),
        (0.011, 0.05, 0.012),
        8,
    )
oval("Sleeve", "skin", (0.043, -0.333, 0.011), (0.015, 0.052, 0.022))
loft(
    "Trouser",
    "tailor",
    [
        (-0.452, 0, 0, 0.072, 0.072),
        (-0.396, 0, 0, 0.081, 0.088),
        (-0.315, 0, 0, 0.088, 0.092),
        (-0.134, 0, 0, 0.098, 0.122),
        (-0.021, 0, 0, 0.106, 0.121),
        (0.058, 0, 0, 0.099, 0.095),
    ],
    16,
    0.016,
)
loft(
    "Shin",
    "tailor",
    [
        (-0.413, 0, 0, 0.07, 0.082),
        (-0.387, 0, 0.004, 0.064, 0.069),
        (-0.371, 0, 0, 0.068, 0.074),
        (-0.338, 0, 0, 0.058, 0.063),
        (-0.153, 0, -0.006, 0.074, 0.088),
        (-0.057, 0, 0, 0.076, 0.081),
        (0.002, 0, 0.008, 0.073, 0.084),
        (0.045, 0, 0, 0.058, 0.068),
    ],
    16,
    0.02,
)
oval("Shin", "shoe", (0, -0.435, 0.077), (0.067, 0.046, 0.153))
oval("Shin", "polymer", (0, -0.469, 0.078), (0.067, 0.015, 0.153))
oval("Waist", "tailor", (0, 0, 0), (0.19, 0.118, 0.129))
loft("Waist", "shoe", [(0.047, 0, 0, 0.182, 0.127), (0.079, 0, 0, 0.181, 0.127)])
# Five-star office chair with curved back, casters, chrome lift and mesh ribs.
for i in range(5):
    t = i * 2 * pi / 5
    x, z = sin(t) * 0.366, cos(t) * 0.366
    beam("Chair", "steel", (0, 0.144, 0), (x, 0.081, z), 0.021)
    for d in [-0.017, 0.017]:
        oval("Chair", "polymer", (x + d, 0.044, z), (0.013, 0.043, 0.043), 12)
beam("Chair", "polymer", (0, 0.118, 0), (0, 0.327, 0), 0.051)
beam("Chair", "steel", (0, 0.229, 0), (0, 0.511, 0), 0.039)
oval("Chair", "polymer", (0, 0.442, 0), (0.336, 0.079, 0.34), 24)
oval("Chair", "mesh", (0, 0.495, 0.006), (0.349, 0.079, 0.346), 28)
for side in (-1, 1):
    beam("Chair", "steel", (0.239 * side, 0.479, 0), (0.349 * side, 0.721, 0), 0.025)
    oval("Chair", "polymer", (0.343 * side, 0.737, 0.018), (0.053, 0.021, 0.206))
    beam(
        "Chair",
        "polymer",
        (0.22 * side, 0.436, -0.027),
        (0.293 * side, 0.67, -0.313),
        0.022,
    )
    beam(
        "Chair",
        "polymer",
        (0.293 * side, 0.67, -0.313),
        (0.292 * side, 1.24, -0.389),
        0.019,
    )
for j in range(35):
    y = 0.635 + 0.0177 * j
    z = -0.305 - 0.003 * j + 0.032 * sin(0.14 * j)
    beam("Chair", "mesh", (-0.285, y, z), (0, y, z - 0.044), 0.0082)
    beam("Chair", "mesh", (0, y, z - 0.044), (0.285, y, z), 0.0082)
oval("Chair", "mesh", (0, 1.265, -0.402), (0.286, 0.047, 0.05))

for name, objects in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if name in ("Specs", "Chair"):
        decimate(obj, 0.55)
bpy.ops.export_scene.gltf(
    filepath=str(root / "crew.glb"),
    export_format="GLB",
    export_apply=True,
    export_animations=False,
    export_yup=True,
)
print("Exported Blender assemblies", len(groups))
