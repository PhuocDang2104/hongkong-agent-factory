"""Draw original sprites, scenery and furnishing atlases from geometric primitives."""
from PIL import Image,ImageDraw
from pathlib import Path
from random import Random
import json

root=Path("frontend/public/office/pixel")
shared=root/"shared"
shared.mkdir(parents=True,exist_ok=True)
palettes={
    "harbour-day":["#E9E0C9","#54898F","#174C48","#AD652C","#ffd689","#fff5c8","#61d6e9","#142c31"],
    "neon-night":["#121931","#323F77","#8472C8","#F18CA7","#28c5e7","#ffc7db","#615fc7","#0b1129"],
    "jade-classic":["#E0EBDA","#438573","#214D3A","#BD8B47","#fedd99","#fbf2d0","#97cebc","#173b3a"],
    "blueprint":["#0C2746","#205889","#418FB4","#92E7EF","#62c2d2","#defeff","#184571","#0a1e37"]
}


def start(w,h,bg=None):
    global im,pen
    im=Image.new("RGBA",(w,h),bg)
    pen=ImageDraw.Draw(im)


def box(x,y,w,h,c,stroke=None):
    pen.rectangle((x,y,x+w-1,y+h-1),c,outline=stroke)


def oval(x,y,w,h,c,stroke=None):
    pen.ellipse((x,y,x+w-1,y+h-1),c,outline=stroke)


def poly(points,c,edge=None):
    pen.polygon(points,c,edge)


def save(path,name,data=None):
    im.save(path/(name+".png"),optimize=True)
    if data is not None:
        (path/(name+".json")).write_text(json.dumps(data,indent=2)+"\n")


def actor(index,x,y,frame):
    fur=["#f39e58","#93603e","#f8e4db","#81bb68"][index]
    shade=["#b85625","#633628","#edaca5","#347864"][index]
    white="#fff2d4"
    ink="#231e2b"
    suit="#1f3043"
    for i in [-1,1]:
        oval(x+i*5-4,y-6,8,6,shade,ink)
    y-=frame%2
    oval(x-11,y-22,22,19,suit,ink)
    poly([(x-6,y-21),(x+6,y-21),(x,y-7)],white)
    box(x-1,y-16,3,6,"#37a79e",ink)
    for i in [-1,1]:
        oval(x+i*9-3,y-10-(frame==2)*3,7,6,fur,ink)
    y-=26
    for i in [-1,1]:
        u=x+i*8
        if index==2:
            oval(u-4,y-21,8,20,fur,ink)
            oval(u-2,y-18,4,15,shade)
        if index in (0,1):
            poly([(x+i*3,y-7),(x+i*12,y-15),(x+i*11,y+1)],fur,ink)
            poly([(u-i*2,y-7),(u+i*2,y-11),(u+i*2,y-5)],shade)
    oval(x-13,y-10,27,22,fur,ink)
    if index==0:
        for u in [-4,0,4]:
            box(x+u,y-9,2,4,shade)
    if index==3:
        oval(x-10,y+2,21,9,white)
    for i in [-1,1]:
        u=x+i*6
        v=y-6 if index==3 else y
        if index in (1,3):
            oval(u-6,v-6,13,13,fur if index==3 else white,ink)
        if index==1:
            oval(u-4,v-4,9,10,"#fab953",ink)
        if index==0:
            oval(x+i*3-4,y+3,9,7,white)
        if frame!=3:
            oval(u-2,v-2,5,6,ink)
            box(u-1,v-1,2,2,"#ffffff")
        else:
            box(u-2,v+1,5,1,ink)
        box(x+i*9-1,y+4,3,2,"#ff998b")
    if index==1:
        poly([(x-2,y+3),(x+2,y+3),(x,y+8)],"#ffa735",ink)
    elif index==3:
        pen.line([(x-5,y+4),(x-3,y+6),(x+3,y+6),(x+5,y+4)],ink)
    else:
        box(x-1,y+3,3,2,ink)
        pen.line([(x-3,y+6),(x,y+5),(x+3,y+6)],ink)


start(128,192)
for i in range(4):
    for frame in range(4):
        actor(i,16+32*frame,48+48*i,frame)
save(shared,"actors",dict(size=[32,48],rows=["cam","muc","bong","com"],fps=5,frames=4))
start(64,16)
for x in (0,32):
    box(x+1,4,14,10,"#ffc471","#302723")
    if x==0:
        box(x+1,2,6,3,"#f9d594","#302723")
    else:
        pen.line([(33,4),(40,10),(46,4)],"#302723")
oval(17,1,10,10,"#b2eee9","#302723")
pen.line([(25,10),(29,14)],"#302723",3)
for y in (2,13):
    box(50,y,12,2,"#ab6331")
poly([(52,4),(59,4),(52,12),(59,12)],"#f5ad45","#302723")
save(shared,"icons",{"tile":16,"order":["folder","search","letter","wait"]})


def plant(x,y):
    box(x-6,y-12,13,13,wood,ink)
    box(x-7,y-13,15,3,gold,ink)
    for n in range(16):
        a,b=x+rng.randint(-16,16),y-rng.randint(16,43)
        pen.line((x,y-12,a,b),teal,2)
        poly([(x,y-13),(a-4,b+3),(a,b-5),(a+4,b+4)],rng.choice([teal,"#679c55",edge]),teal)


def lamp(x,y):
    box(x-6,y,13,3,gold,ink)
    box(x-1,y-23,3,23,gold,ink)
    oval(x-11,y-28,23,15,cream,wood)
    box(x-12,y-18,25,4,gold,wood)
    box(x-5,y-27,2,9,gold)
    box(x+5,y-27,2,9,gold)


def skyline(path):
    start(640,85,sky)
    for i in range(18):
        x,y=rng.randrange(640),rng.randrange(22)
        if night:
            box(x,y,1,1,cream)
        elif not plan:
            oval(x,y,29,5,cream)
            oval(x+6,y-4,13,7,cream)
    for x in range(0,680,45):
        poly([(x-60,51),(x,rng.randint(9,30)),(x+60,51)],edge)
    for x in range(0,640,8):
        h=rng.randrange(10,39)
        box(x,57-h,9,h,teal if night else rng.choice([cream,edge,gold]),ink)
        for j in range(59-h,54,3):
            box(x+2,j,4,1,rng.choice([gold,cream]) if night else teal)
    for x in (76,197,433,535):
        box(x,6,14,51,edge,ink)
        box(x+2,2,1,6,ink)
        for y in range(7,51,12):
            pen.line((x,y,x+13,y+12),cream)
            pen.line((x+13,y,x,y+12),cream)
    box(0,57,640,28,edge)
    for i in range(220):
        box(rng.randrange(640),rng.randrange(59,83),rng.randrange(2,12),1,rng.choice([teal,cream,sky]))
    if not plan:
        poly([(288,69),(317,69),(313,74),(293,74)],ink)
        box(293,63,19,6,cream,teal)
        box(296,65,13,2,teal)
    for x in range(0,641,64):
        box(x-2,0,5,85,teal,ink)
        box(x+2,0,1,85,gold)
    save(path,"skyline")


for name,palette in palettes.items():
    rng=Random(79)
    path=root/"themes"/name
    path.mkdir(parents=True,exist_ok=True)
    ground,edge,teal,wood,gold,cream,sky,ink=palette
    night,plan,jade=name=="neon-night",name=="blueprint",name=="jade-classic"
    skyline(path)
    start(640,320,ground)
    for y in range(0,321,16):
        box(0,y,640,1,edge if plan or night else "#d3af86")
        for x in range((y//16%2)*16,640,16 if plan else 32):
            box(x,y,1,16,edge if plan or night else "#c7a77c")
            if not plan:
                box(x+1,y+1,29,1,ink if night else cream)
    box(0,0,640,7,wood,ink)
    for idx,(x,y) in enumerate(((144,80),(480,80),(144,240),(480,240))):
        box(x-124,y-59,249,120,teal,ink)
        box(x-120,y-55,241,112,edge if plan else teal,gold)
        box(x-117,y-52,235,106,ground if plan else teal,wood)
        if not plan:
            for side in (-1,1):
                cx=x+side*73
                box(cx-22,y-60,44,30,wood,ink)
                for j in range(3):
                    box(cx-20,y-58+j*9,40,9,teal if jade else wood,ink)
                    box(cx-4,y-55+j*9,9,2,gold)
                if not jade:
                    for j in range(5):
                        box(cx-16+j*6,y-73,6,14,rng.choice([teal,edge,wood]),ink)
                        box(cx-14+j*6,y-69,3,1,cream)
            plant(x-109,y+4)
            if not jade:
                plant(x+108,y-12)
            oval(x-24,y-41,49,58,ink,gold)
        box(x-83,y+9,167,36,ink,wood)
        for i in range(-78,78,13):
            box(x+i,y+12,12,29,wood if not plan else ground,ink)
        box(x-91,y-3,183,18,wood,ink)
        box(x-89,y-1,179,12,gold if not plan else ground,cream)
        box(x-24,y+1,49,10,teal,ink)
        for j in range(3):
            box(x-20,y+3+j*2,39,1,edge)
        if not plan:
            lamp(x-65,y+3)
            for j in range(4):
                box(x+43+j%2,y+6-j*3,25,4,cream,ink)
            if idx in (1,3):
                for sx in (-41,41):
                    box(x+sx-13,y-25,27,23,ink,gold)
                    for j in range(6):
                        h=rng.randint(2,14)
                        box(x+sx-10+j*3,y-7-h,2,h,edge if j%2 else sky)
            if idx==0:
                oval(x+25,y-2,12,9,wood,ink)
                box(x+29,y-4,4,3,cream,ink)
            box(x-128,y+50,256,12,edge,ink)
            box(x-128,y+51,256,1,cream)
            for a in (-129,125):
                box(x+a,y+44,5,22,gold,ink)
        else:
            for j in range(-93,109,8):
                box(x+j,y+53,4,1,gold)
    if plan:
        pen.line((144,147,480,147,480,164),wood,2)
    save(path,"tiles",{"width":640,"height":320,"grid":[40,20]})
    (path/"theme.json").write_text(json.dumps(dict(id=name,sceneVersion=1,atlas="tiles.png",background="skyline.png",palette=palette,reducedMotion=True),indent=2)+"\n")
