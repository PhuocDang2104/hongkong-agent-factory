"""Original modular office, vertex-lit in metres. Run in Blender background on ATOMS."""
import bpy
import math
import random
import json
from pathlib import Path
from math import pi,cos,sin

root=Path("assets/three")
root.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.render.fps=24
scene.frame_end=72
materials={}
parts={}
anchors={}
rng=random.Random(747)
wood="915538"
dark="37232a"
walnut="623d30"
brass="d5a05f"
light="ffdc95"
pine="23544b"
navy="172531"
ivory="f5ebcc"
black="10141e"
aqua="70dec7"


def mat(color):
    if color in materials:
        return materials[color]
    material=bpy.data.materials.new("finish_"+color)
    material.use_nodes=True
    surface=material.node_tree.nodes["Principled BSDF"]
    rgba=[(int(color[i:i+2],16)/255)**2.2 for i in [0,2,4]]+[1.]
    surface.inputs["Base Color"].default_value=rgba
    surface.inputs["Roughness"].default_value=.55
    if color in (light,aqua,"efaa50","c1e2ff"):
        surface.inputs["Emission Color"].default_value=rgba
        surface.inputs["Emission Strength"].default_value=1.3
    if color==brass:
        surface.inputs["Metallic"].default_value=.36
    if color=="92d9db":
        surface.inputs["Alpha"].default_value=.2
        material.surface_render_method='DITHERED'
    materials[color]=material
    return material


def geom(color,vs,fs):
    v,f,mi=parts.setdefault(group,([],[],[]))
    offset=len(v)
    v.extend((x+ox,y+oy,z) for x,y,z in vs)
    f.extend(tuple(offset+j for j in face) for face in fs)
    mat(color)
    mi.extend([color]*len(fs))


def box(x,y,z,w,d,h,c):
    vs=[(x+i*w/2,y+j*d/2,z+k*h/2) for k in [-1,1] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    geom(c,vs,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)])


def lathe(x,y,z,rings,c,n=12,stretch=1,angle=0):
    vs=[]
    for r,dz in rings:
        for i in range(n):
            a=2*pi*i/n
            dx=r*cos(a)
            vs.append((x+dx*cos(angle)+dz*sin(angle),y+r*sin(a)*stretch,z+dz*cos(angle)-dx*sin(angle)))
    fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n) for j in range(len(rings)-1)]
    fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    geom(c,vs,fs)


def ball(x,y,z,r,c,stretch=1,height=1,angle=0):
    lathe(x,y,z,[(r*cos(i*pi/12),r*height*sin(i*pi/12)) for i in range(-5,6)],c,10 if low else 16,stretch,angle)


def cylinder(x,y,z,r,h,c):
    lathe(x,y,z,[(r,-h/2),(r,h/2)],c,16)


def lamp(x,y,z):
    cylinder(x,y,z+.03,.17,.06,brass)
    cylinder(x,y,z+.34,.028,.66,brass)
    lathe(x,y,z+.6,[(.28,-.1),(.25,0),(.1,.12)],light)
    cylinder(x,y,z+.49,.287,.023,brass)
    ball(x,y,z+.74,.05,brass)


def tree(x,y,scale=1):
    s=scale
    lathe(x,y,0,[(.21*s,.01),(.32*s,.6*s),(.34*s,.66*s)],walnut)
    cylinder(x,y,.62*s,.35*s,.05,brass)
    for j in range(6 if low else 13):
        a=j*2.4
        ball(x+.19*s*cos(a),y+.23*s*sin(a),s*(1.14+.18*sin(a*3)),.135*s,
             ["47825a","37705a","659758"][j%3],.68,4.5,.6*cos(a))


def console(x,y,z,w=1):
    box(x,y,z+.2,.08,.1,.37,brass)
    box(x,y,z+.46,w,.09,.56,black)
    box(x,y-.051,z+.46,w-.07,.016,.48,"244663")
    for i in range(7):
        h=.08+.21*rng.random()
        box(x+w*(i-3)/9,y-.064,z+.26+h/2,w*.06,.016,h,"579cae" if i<5 else aqua)


def desk(i):
    if i==0:
        for k in range(27):
            x=(k-13)*.145
            y=.17*x*x-.38
            box(x,y,.44,.15,.76,.86,wood if k%2 else walnut)
            box(x,y,.07,.16,.8,.07,brass)
            box(x,y,.89,.17,.88,.1,dark)
            box(x,y,.96,.17,.87,.055,wood)
            box(x,y-.435,.84,.16,.035,.04,light)
    else:
        for x in (-1.39,1.39):
            box(x,0,.45,.81,1,.88,walnut)
            for j in range(3):
                box(x,-.517,.18+j*.26,.73,.07,.23,wood)
                box(x,-.57,.18+j*.26,.21,.03,.034,brass)
        box(0,0,.63,2,.45,.45,walnut)
        box(0,0,.91,3.96,1.22,.16,dark)
        box(0,0,1,4,1.25,.06,wood)
        box(0,-.63,.92,3.9,.025,.035,brass)
        box(0,-.19,1.04,1.37,.65,.02,brass)
        box(0,-.19,1.06,1.32,.6,.02,pine)
    if i==1:
        console(-1.19,.12,1.04,1.13)
        console(1.19,.12,1.04,1.13)
    else:
        lamp(1.36,.12,1.04)
    if i==3:
        for j in range(3):
            console((j-1)*1.36,2.06,1.18,1.35)
    if i in (0,2):
        console(-1.03,.11,1.03,.85)
    box(0,-.29,1.08,.74,.24,.035,navy)
    if not low:
        for j in range(3):
            box(0,-.38+j*.069,1.105,.67,.019,.011,"83979d")
        for j in range(6):
            box(-1.53,-.21,1.07+j*.038,.52,.41,.032,ivory if j%2 else brass)
        cylinder(.79,-.1,1.17,.11,.28,ivory)
        cylinder(.79,-.1,1.318,.1,.01,walnut)
    box(0,.96,.9,1.12,.25,1.36,pine)
    for s in (-1,1):
        box(s*.59,.96,.91,.04,.26,1.36,brass)


def room(i):
    box(0,0,.014,5.87,4.47,.025,brass)
    box(0,0,.031,5.8,4.4,.012,pine if i==0 else "28343f")
    for s in (-1,1):
        box(s*2.85,0,.045,.022,4.32,.012,brass)
        box(0,s*2.13,.045,5.7,.022,.012,brass)
    for j in range(3):
        x=(j-1)*1.63
        box(x,2.04,.43,1.61,.65,.82,walnut)
        box(x,2.04,.87,1.62,.72,.08,wood)
        for k in (-1,1):
            box(x+k*.39,1.704,.43,.74,.035,.71,dark)
            box(x+k*.09,1.674,.47,.04,.04,.18,brass)
        if i!=3 and not low:
            for k in range(7):
                h=rng.uniform(.32,.49)
                box(x-.47+k*.14,2,.9+h/2,.114,.34,h,rng.choice([pine,navy,walnut,ivory]))
                box(x-.47+k*.14,1.827,1.06,.115,.03,.04,brass)
    tree(-2.95,1.7,.95)
    tree(2.88,1.68,.7)
    lamp(-2.01,1.95,.92)
    desk(i)
    if not low:
        for s in (-1,1):
            box(s*1.16,-1.52,.38,.86,.74,.21,pine)
            box(s*1.16,-1.89,.62,.86,.15,.65,pine)
            for a in (-1,1):
                box(s*1.16+.34*a,-1.52,.21,.055,.61,.4,brass)


def animal(index):
    fur=["e89142","a16845","f5e8dd","79b951"][index]
    ear=["fcbe9a","623530","efadad","93cb63"][index]
    # Fitted suit, shirt, lapels, tie and paws.
    ball(0,.47,1.29,.448,navy,.78,1.1)
    ball(0,.17,1.43,.215,ivory,.4,1.1)
    ball(0,.075,1.36,.065,pine,.7,1.8)
    for s in [-1,1]:
        ball(.39*s,.25,1.31,.139,navy,1.24,1.6,.45*s)
        ball(.43*s,.02,1.18,.144,fur,1.22,.75)
    ball(0,.39,1.99,.57,fur,.76,.84)
    for s in [-1,1]:
        if index in [0,1]:
            lathe(.363*s,.4,2.36,[(.195,-.19),(.02,.26)],fur,10,.76,s*.38)
            lathe(.366*s,.302,2.37,[(.119,-.08),(.01,.2)],ear,8,.46,s*.38)
        if index==2:
            ball(.235*s,.44,2.57,.146,fur,.75,2.92,s*.24)
            ball(.235*s,.35,2.57,.092,ear,.45,3.65,s*.24)
        if index==3:
            ball(.31*s,.31,2.26,.245,fur)
            ball(0,.14,1.86,.39,"dce687",.52,.55)
        ex=.228*s if index!=3 else .31*s
        ez=2.055 if index!=3 else 2.29
        if index==1:
            ball(ex,.044,ez,.23,ivory,.44,1.05)
            ball(ex,-.038,ez,.17,"d5a052",.51)
        if index==0:
            ball(.112*s,-.002,1.89,.143,ivory,.48,.75)
        ball(ex,-.018,ez,.112 if index!=2 else .088,black,.77,1.15)
        ball(ex-.024,-.093,ez+.04,.033,"c1e2ff")
        ball(.367*s,.048,1.93,.068,"f39680",.29,.48)
    if index==3:
        for j in range(-6,7):
            ball(.039*j,-.062+.002*j*j,1.858+.0024*j*j,.017,black)
    else:
        ball(0,-.087,1.936,.072,"faac39" if index==1 else "9c5353",.81,1.54 if index==1 else .71)


def assemble():
    for name,(vs,fs,mi) in parts.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vs,[],fs)
        colors=list(dict.fromkeys(mi))
        for c in colors:
            mesh.materials.append(materials[c])
        for poly,c in zip(mesh.polygons,mi):
            poly.material_index=colors.index(c)
            if name.startswith("desk."):
                poly.use_smooth=True
        obj=bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)
        if name.startswith("desk."):
            x,y=anchors[name]
            bpy.ops.object.armature_add(location=(x,y,1.05))
            arm=bpy.context.object
            arm.name="Rig."+name
            bone=arm.pose.bones[0]
            bone.rotation_mode="XYZ"
            obj.parent=arm
            obj.matrix_parent_inverse=arm.matrix_world.inverted()
            weights=obj.vertex_groups.new(name=bone.name)
            weights.add(list(range(len(vs))),1.0,"REPLACE")
            obj.modifiers.new("Pose",'ARMATURE').object=arm
            for frame,angle in [(1,0),(21,.055),(37,0),(53,-.055),(73,0)]:
                bone.rotation_euler[1]=angle
                bone.rotation_euler[0]=abs(angle)*.55
                bone.keyframe_insert("rotation_euler",frame=frame)
            arm.animation_data.action.name="work."+name
        elif name.startswith("room") and not low:
            mod=obj.modifiers.new("Joinery","BEVEL")
            mod.width=.018
            mod.segments=1


for low in [True,False]:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    rng.seed(747)
    parts={}
    ox=oy=0
    group="Floor"
    box(0,0,-.23,16,11.6,.42,black)
    for i in range(32):
        for j in range(12):
            box(i*.5-7.75,j*.96-5.28,-.062,.493,.95,.118,rng.choice(["59535a","57505a","504e56"]))
    for s in [-1,1]:
        box(.598*s,0,0,.026,11.4,.018,brass)
        box(0,.399*s,0,15.7,.022,.018,brass)
        box(7.91*s,0,.59,.16,11.5,1.18,walnut)
        for y in [-4.9,-1.1,1.1,4.9]:
            box(7.84*s,y,1.17,.2,.45,1.32,brass)
            box(7.75*s,y,1.19,.16,.32,1.12,light)
    group="Windows"
    box(0,5.78,1.65,15.9,.11,3.3,"92d9db")
    for j in range(13):
        x=(j-6)*1.31
        box(x,5.7,1.7,.083,.16,3.4,navy)
        if j%3==0:
            box(x,5.61,1.62,.25,.29,3.24,walnut)
            box(x,5.44,1.8,.1,.03,1.08,light)
    group="Glass"
    for s in (-1,1):
        for t in (-1,1):
            box(4.7*s,2.59*t-2.22,.54,6.1,.052,1.04,"92d9db")
            box(4.7*s,2.59*t-2.22,1.08,6.11,.075,.055,brass)
            for x in (1.65,7.73):
                box(x*s,2.59*t-2.22,.54,.06,.07,1.09,brass)
            box(.7*s,3*t,.52,.03,3.42,1,"92d9db")
            box(.7*s,3*t,1.04,.045,3.42,.048,brass)
    for i,key in enumerate(["cam","muc","bong","com"]):
        ox,oy=(-4.17 if i%2==0 else 4.17),(2.6 if i<2 else -2.67)
        group="room."+key
        room(i)
        group="desk."+key
        anchors[group]=(ox,oy)
        animal(i)
    assemble()
    scene.frame_set(1)
    if not low:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path("assets/blender/trade-hk.blend").resolve()),compress=True)
    bpy.ops.export_scene.gltf(filepath=str((root/("lite.glb" if low else "office.glb")).resolve()),
        export_format="GLB",export_apply=True,export_animations=True,export_yup=True,export_force_sampling=True)
(root/"scene.json").write_text(json.dumps({"unit":"m","rooms":["office.glb","lite.glb"],
    "anchors":{k:[x,1.95,-y] for k,(x,y) in anchors.items()}},indent=2)+"\n")
