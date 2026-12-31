"""ATOMS / Wan Chai. Model the Atomix section in metres with Blender's Z axis up.
blender -b --factory-startup --python-exit-code 1 -P assets/blender/hennessy.py
"""
from collections import defaultdict
from pathlib import Path
import json
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.name = "ATOMS • Wan Chai"
scene.render.fps = 24
materials = {}
meshes = defaultdict(lambda: ([], [], []))
root = Path("frontend/studio-public/district")
root.mkdir(exist_ok=True, parents=True)


def material(label, color, metal=0., rough=.45, light=0., alpha=1.):
    m = bpy.data.materials.new(label)
    materials[label] = m
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"].inputs
    rgba = [((int(color[i:i+2], 16)/255+.055)/1.055)**2.4 for i in (0, 2, 4)]+[1.]
    bsdf["Base Color"].default_value = rgba
    bsdf["Metallic"].default_value = metal
    bsdf["Roughness"].default_value = rough
    bsdf["Alpha"].default_value = alpha
    if light:
        bsdf["Emission Color"].default_value = rgba
        bsdf["Emission Strength"].default_value = light
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    m.use_backface_culling = True


material("Vision", "88A8B9", .59, .13)
material("Tint", "334751", .57, .2)
material("Fins", "BCC8CE", .66, .28)
material("Steel", "8F9A9E", .75, .26)
material("Pale", "ECEBE4", .4, .31)
material("Joint", "182128", .28, .38)
material("Grille", "4B5054", .34, .54)
material("Limestone", "BEBEB7")
material("Lobby", "6B8585", .37, .13, alpha=.29)
material("Bronze", "926B46", .46, .3)
material("Oak", "714A34", .05, .45)
material("Cove", "FFD397", .3, .36, .34)
material("Light", "FFE3B1", .04, .28, 1.9)
material("Ink", "112745", .16, .25)
material("Leaf", "375740", .04, .76)


def mesh(mat, verts, faces):
    vs, fs, ids = meshes[part]
    start = len(vs)
    # Author using the studio's world axes. glTF maps Blender Y to -Z.
    vs.extend((x, -z, y) for x, y, z in verts)
    fs.extend(tuple(start+k for k in face) for face in faces)
    ids.extend([mat]*len(faces))


def prism(mat, ring, y, h, top=None):
    n = len(ring)
    mesh(mat, [(x, y, z) for x, z in ring]+[(x, y+h, z) for x, z in (top or ring)],
         [tuple(range(n)), tuple(reversed(range(n, 2*n)))] +
         [(j, n+j, n+(j+1)%n, (j+1)%n) for j in range(n)])


def slab(mat, x, bottom, z, w, h, d):
    prism(mat, [(x+i*w/2, z+j*d/2) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1))], bottom, h)


def corner(x, z, cut):
    return [(-x+cut,-z), (x-cut,-z), (x,-z+cut), (x,z-cut),
            (x-cut,z), (-x+cut,z), (-x,z-cut), (-x,-z+cut)]


# The recessed ground floor is visible through low-iron glazing. Behind it are a
# travertine reception, a ceiling of timber blades, lifts and a lit gallery.
plan = json.loads(Path("frontend/src/plugins/office3d/atomix/TowerPlan.json").read_text())
span, cols = plan["side"], plan["bays"]
half, bay = span/2, span/cols
line, rise = plan["glassLine"], plan["storey"]
part = "Podium"
grade = -82
for i in range(4):
    slab("Limestone", 0, grade+i*.083, .2, 46-i*.25, .086, 37.8-i*.47)
y = grade+.33
slab("Grille", 0, y, -2.5, 43.6, 10.05, 26)
slab("Oak", 0, y, 10.5, 41.4, 5.92, .18)
slab("Ink", 0, y, 10.63, 8.4, 5.95, .23)
slab("Bronze", 0, y+.05, 12.55, 5.84, 1.03, 1.2)
slab("Light", 0, y+1.08, 12.55, 5.93, .055, 1.24)
slab("Limestone", 0, y+.2, 12.65, 5.97, .8, 1.15)
for i in range(-20, 21):
    slab("Light" if i%3 == 0 else "Oak", i, y+5.43, 13.45, .082, .08, 6.45)
for s in (-1, 1):
    slab("Limestone", 21.9*s, y, -10.5, 1.14, 10.23, 11.35)
    slab("Tint", 21.92*s, y, 5.92, .13, 10.09, 21.2)
    for j in range(15):
        slab("Fins", 22.05*s, y, -4.67+j*1.51, .26, 10.04, .08)
    for i in range(12):
        slab("Steel", 21.9*s, y+i*.833, -10.5, 1.17, .022, 11.39)
    for k in range(3):
        x = s*(7.55+k*4.69)
        slab("Bronze", x, y, 10.8, 3.66, 4.18, .19)
        for q in (-1, 1):
            slab("Steel", x+q*.69, y, 10.92, 1.36, 3.94, .12)
        slab("Light", x, y+4.27, 10.97, 3.22, .09, .061)
        slab("Limestone", x+2*s, y, 13.3, .82, 5.62, 3.6)
    for i in range(5):
        x = s*(3.11+i*4.34)
        slab("Steel", x, y, 16.34, .21, 5.51, .31)
    slab("Lobby", s*12.24, y, 16.39, 18.03, 5.52, .06)
    slab("Lobby", s*2.62, y, 16.45, 1.17, 4.28, .06)
    slab("Lobby", s*1.02, y+3.81, 16.45, 2.02, .53, .06)
    for i in range(13):
        x = s*(3.23+i*1.5)
        slab("Fins", x, y, 16.48, .043, 5.58, .078)
    for i in range(9):
        x = s*(4+i*.6)
        slab("Pale", x, y, 11, .077, 5.3, .27)
    for x in (2.89, 3.12):
        slab("Steel", s*x, y, 16.54, .09, 4.39, .14)
slab("Grille", 0, y+4.29, 16.88, 11.4, .153, 4.7)
slab("Fins", 0, y+4.435, 16.88, 11.61, .103, 4.83)
slab("Light", 0, y+4.264, 19.18, 11.15, .04, .06)
slab("Lobby", 0, y+4.55, 16.39, 6.44, .99, .07)
slab("Steel", 0, y+5.5, .3, 44.6, .27, 33.22)
slab("Tint", 0, y+5.77, -1.37, 43.6, 4.27, 32.54)
slab("Lobby", 0, y+5.77, 16.54, 43.63, 4.27, .05)
for i in range(-13,14):
    if i%7 in (1,2,3,4):
        slab("Bronze", 1.45*i, y+5.79, 15.01, 1.44, 4.18, .16)
        for j in range(5):
            slab("Grille", 1.45*i, y+6+j*.665, 15.11, 1.44, .065, .27)
    slab("Cove", 1.45*i, y+9.46, 15.65, 1.31, .04, .11)
    slab("Steel", 1.45*i, y+5.77, 15.19, .14, 4.27, .18)

for i in range(-15, 16):
    slab("Fins", i*1.45, y+5.77, 16.67, .078, 4.28, .38)
    if i%4 in (0,1):
        slab("Cove", i*1.45+.69, y+8.96, 16.55, 1, .029, .03)
slab("Grille", 0, y+7.32, 16.56, 43.54, .076, .099)
slab("Pale", 0, y+10, 0, 45.06, .27, 34.36)
slab("Steel", 0, y+10.27, 0, 44.79, .16, 34.07)

# A chamfered core carries the load into a flared, ribbed transfer collar.
stem = -71.25
belt = -64.04
plate = line - 14*rise
prism("Grille", corner(9.2,9.2,2.02), stem, belt-stem)
for i in range(13):
    prism("Pale", corner(9.47,9.47,2.05), stem+i*.552, .408)
last = corner(9.3,9.3,2.047)
for i in range(9):
    a = (i+1)/9
    dt = (plate-belt)/9
    extent = 9.3+(half-1.78-9.3)*a
    ring = corner(extent,extent,2.047+2.08*a)
    prism("Steel", last, belt+i*dt, dt, ring)
    prism("Pale", ring, belt+(i+1)*dt-.21, .21)
    prism("Cove", ring, belt+(i+1)*dt-.258, .046)
    last = ring
for side in (-1,1):
    for turn in (0,1):
        def rib(r):
            return [(u,side*r+v) if turn else (side*r+v,-u) for u,v in ((-.43,-.14),(.43,-.14),(.43,.14),(-.43,.14))]
        r, end = 9.58, half-1.28
        prism("Grille", rib(r), stem, belt-stem)
        prism("Grille", rib(r), belt, plate-belt, rib(end))
slab("Pale", 0, plate-.15, 0, span-.02, .151, span-.02)
for i in range(1,cols):
    slab("Steel", i*bay-half, plate-.17, 0, .031, .04, span-.05)
    slab("Steel", 0, plate-.17, i*bay-half, span-.05, .04, .031)

# Studio uses the gallery as the glazed storey directly under the open Agents floor.
for part, low, count in (("Shaft",plate,14), ("Gallery",line,1), ("Crown",line+rise,12)):
    height = count*rise
    slab("Vision", 0, low, 0, span, height, span)
    for turn in (0,1):
        for s in (-1,1):
            def panel(material, pos, off, level, length, h, depth):
                if turn:
                    slab(material, s*(half+off), level, pos, depth, h, length)
                else:
                    slab(material, pos, level, s*(half+off), length, h, depth)
            for j in range(cols+1):
                x = (j/cols-.5)*span
                panel("Fins", x, .083, low, .065, height, .204)
                panel("Pale", x, .195, low, .03, height, .018)
                if part == "Shaft" and j < cols and (j % 6 != 1):
                    panel("Steel", x+bay/2, .044, low, .036, 6*rise, .118)
            for j in range(count):
                yy = low+j*rise
                panel("Steel",0,.014,yy,span,.081,.064)
                panel("Fins",0,.019,yy+3.01,span,.043,.058)
                if part == "Shaft" and j in (2,5):
                    panel("Tint",0,.033,yy+1.35,span,2.6,.05)
            for x in ((0,) if turn else (-7*bay,7*bay)):
                panel("Joint", x, .15, low, .735, height, .262)
                for a in (-.36,.36):
                    panel("Steel", x+a, .296, low, .049, height, .14)
    if part == "Crown":
        top = low+height
        slab("Fins",0,top,0,span+.22,.3,span+.22)
        slab("Grille",0,top+.3,0,span-.3,.22,span-.3)
        slab("Steel",0,top+.52,0,18,2.15,14)
        for i in range(10):
            slab("Joint",0,top+.63+i*.207,0,18.14,.066,14.16)
        for s in (-1,1):
            for i in range(6):
                slab("Pale",s*12.56,top+.51,-8.21+i*3.3,3.68,.99,2.94)
                for j in range(9):
                    slab("Grille",s*12.56,top+1.5,-9.33+i*3.3+j*.27,3.28,.05,.14)
            slab("Steel",s*(half-.15),top+.3,0,.22,.84,span-.08)
            slab("Steel",0,top+.3,s*(half-.15),span-.1,.84,.21)

for name, (vs, fs, ids) in meshes.items():
    data = bpy.data.meshes.new(name)
    data.from_pydata(vs, [], fs)
    data.update()
    slots = list(dict.fromkeys(ids))
    for label in slots:
        data.materials.append(materials[label])
    data.polygons.foreach_set("material_index",[slots.index(s) for s in ids])
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    print(name, len(fs), "faces")

# Narrow extruded metal letters on the canopy. Keep the office brand inside.
for line, size, level, z, mat in (("O N E   H E N N E S S Y", .87, y+4.55, 19.04, "Pale"),
                                 ("A T O M S", 1.22, y+2.85, 10.78, "Light")):
    bpy.ops.object.text_add(location=(0,-z,level), rotation=(1.570796327,0,0))
    signage = bpy.context.object
    signage.name = "Sign"
    face = signage.data
    face.body, face.size, face.align_x = line, size, "CENTER"
    face.extrude, face.bevel_depth, face.resolution_u, face.bevel_resolution = .041,.006,4,0
    face.materials.append(materials[mat])
    bpy.ops.object.convert(target="MESH")

bpy.ops.wm.save_as_mainfile(filepath=str(Path("assets/blender/OneHennessy.blend").resolve()),compress=True)
bpy.ops.export_scene.gltf(filepath=str((root/"hennessy.glb").resolve()),export_format="GLB",
                          export_animations=False,export_apply=True,export_yup=True)
