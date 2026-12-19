"""Bake diffuse interreflection and sky visibility for the fixed furniture on Floor 23."""

import bpy
import math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

vertices, faces, albedos = [], [], []
oak = (0.65, 0.39, 0.21)
white = (0.84, 0.79, 0.73)
steel = (0.17, 0.20, 0.23)


def box(x, z, w, d, h, bottom=0, albedo=white):
    first = len(vertices)
    for y in (bottom, bottom + h):
        for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
            vertices.append((x + a * w / 2, z + b * d / 2, y))
    for face in [
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ]:
        faces.append(tuple(first + k for k in face))
        albedos.append(albedo)


def desk(x, z, w=3.26, d=1.37):
    box(x, z, w, d, 0.107, 0.788, oak)
    for s in (-1, 1):
        for r in (-1, 1):
            box(
                x + s * (w * 0.5 - 0.14),
                z + r * (d * 0.5 - 0.12),
                0.086,
                0.086,
                0.81,
                0,
                steel,
            )
    box(x, z - 0.95, 0.654, 0.741, 0.197, 0.421, steel)


for x, z in [
    (-2.33, -5.22),
    (2.16, -5.22),
    (-11.28, 2.12),
    (-5.81, 2.12),
    (-11.28, 6.51),
    (-5.81, 6.51),
    (6.81, -5.03),
    (11.18, -5.03),
    (6.92, 4.36),
]:
    desk(x * 1.24, z * 1.27)
desk(-11.879, -6.477, 4.65, 1.55)
for x in (-13.906, -7.24):
    desk(x, 10.216, 3.617, 1.156)
for x in (-5.697, 5.697):
    box(x, -9.49, 0.205, 5.014, 3.61)
for x in [-0.617, 1.363]:
    for z in [3.26, 6.98]:
        box(x, z, 1.13, 1.17, 0.81, 0.13, oak)
box(0.373, 5.12, 1.55, 1.55, 0.116, 0.447, oak)
box(-18.026, -6.82, 0.182, 10.52, 3.634)
box(-11.88, -11.976, 12.245, 0.192, 3.72)
box(-1.51, -11.932, 7.429, 0.19, 3.67, 0, oak)
box(14.384, 2.14, 3.21, 1.11, 2.64, 0, steel)
box(0.38, 10.543, 5.58, 0.87, 1.256)
for x, z, w, d in [
    (-11.71, -11.26, 7.023, 0.57),
    (-1.554, -11.24, 5.362, 0.57),
    (3.12, -11.21, 3.655, 0.57),
    (9.16, -11.22, 4.66, 0.57),
    (-17.35, 5.98, 0.57, 4.334),
    (-3.983, 5.437, 0.57, 4.128),
    (8.307, 10.787, 5.65, 0.57),
    (17.263, 6.014, 0.57, 4.989),
]:
    box(x, z, w, d, 1.1, 0, oak)
# Cosine-weighted hemisphere. A second diffuse bounce estimates light reflected by the room.
bvh = BVHTree.FromPolygons(vertices, faces)


def hemi(i, n):
    a = i * 2.3999632297
    q = (i + 0.5) / n
    return (math.cos(a) * math.sqrt(q), math.sin(a) * math.sqrt(q), math.sqrt(1 - q))


N = 42
rays = [Vector(hemi(i, N)) for i in range(N)]
up = Vector((0, 0, 1))
bounce = {
    tuple(norm): [up.rotation_difference(norm) @ v for v in rays]
    for norm in [
        Vector((i, j, k))
        for i in range(-1, 2)
        for j in range(-1, 2)
        for k in range(-1, 2)
        if abs(i) + abs(j) + abs(k) == 1
    ]
}
w, h = 384, 256
pixels = []
for v in range(h):
    for u in range(w):
        point = Vector(
            (((u + 0.5) / w - 0.5) * 36.8, ((v + 0.5) / h - 0.5) * 24.63, 0.025)
        )
        color = [0.0, 0.0, 0.0]
        for i, ray in enumerate(rays):
            hit, n, j, distance = bvh.ray_cast(point, ray, 6.0)
            if j is None:
                for k in range(3):
                    color[k] += 1
                continue
            secondary = bounce[tuple(round(c) for c in n)][
                (i * 29 + v * 7 + u * 13) % N
            ]
            hp, _, _, _ = bvh.ray_cast(hit + n * 0.003, secondary, 4.0)
            sky = (0.76 if secondary.z > 0 else 0.32) if hp is None else 0.12
            for k in range(3):
                indirect = sky * albedos[j][k]
                color[k] += indirect + (1 - indirect) * min(1, distance / 6) ** 1.33
        pixels.extend([*[(v / N) for v in color], 1])
image = bpy.data.images.new(
    "Studio light", width=w, height=h, alpha=False, float_buffer=True
)
image.colorspace_settings.name = "Non-Color"
image.pixels.foreach_set(pixels)
image.filepath_raw = "/cache/irradiance.png"
image.file_format = "PNG"
image.save()
print("Baked", w, h, "texels with", N, "samples per texel")
