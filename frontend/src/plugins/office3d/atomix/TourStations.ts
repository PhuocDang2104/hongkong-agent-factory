import * as T from 'three'
import { Instances, robotHead } from './Assets'
import { board, desk, plant, screen, shelf } from './Furniture'
import { Kit, Library, cream, frame, ink, tau } from './Kit'
import { arc, officePlate } from './RoundOffice'
import { drawWordmark, grade } from './TowerProfile'
import { factoryX } from './Tower'
import { mascots } from './Mascots'
import { pixelWorker } from './PixelWorker'

const blue = 0x006bb8
const steel = 0xaab7c4
const amber = 0xffb125
export const road = grade + .86
const deskLevel = .009
export const lineX = factoryX
export const lineZ = 1.28
export const dock = -factoryX + 4
export const yardZ = -5.5
const truckZ = 7.93
const beltHeight = .8
const headScale = 1.04
const beltLength = 11.8
const smooth = T.MathUtils.smoothstep

function sign(m: Kit, text: string, x: number, y: number, z: number, w: number, h: number, color = '#005e9f') {
  m.box(x, y, z, w+.06, h+.06, .13, ink)
  m.panel('tour-'+text+'-'+color+'-'+w+'-'+h, x, y, z+.07, w, h, ctx => {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 512, 288)
    ctx.scale(1, w / (h * 512/288))
    if (text === 'VNPT') {
      drawWordmark(ctx,256,256*h/w,Math.min(455,512*h/w*3.68))
      return
    }
    if (text.startsWith('VNPT   /   ')) {
      drawWordmark(ctx, 104, 256 * h / w, 173, '#ffffff')
      ctx.fillStyle = 'white'
      ctx.font = 'bold 33px Inter Variable, sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText(text.slice(text.indexOf('/')), 216, 260 * h / w, 272)
      return
    }
    ctx.font = '900 ' + Math.round(Math.min(105, 720 / text.length, 348*h/w)) + 'px Inter Variable, sans-serif'
    ctx.fillStyle = 'white'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText(text, 256, 263*h/w, 458)
  })
}

function rollers(m: Kit, start: number, end: number, z: number, top: number) {
  const middle = (start+end)/2
  for (const s of [-1,1]) {
    m.box(middle,top-.17,z+s*.55,end-start,.28,.09,frame)
    m.box(middle,top-.13,z+s*.60,end-start,.105,.02,blue)
    for (let x=start+.24;x<end;x+=1.43) {
      m.add('metal',x,(top-.28)/2,z+s*.44,.103,top-.28,.11,steel)
      m.box(x,.05,z+s*.44,.24,.10,.27,frame)
    }
  }
  for (let x=start+.07;x<end;x+=.149) m.post(x,top-.068,z,.136,1.06,steel,Math.PI/2)
  m.shade(middle,z,end-start+1.2,2.26)
}

// A low two-piece base grounds each cutaway and leaves the front open.
function foundation(m: Kit, w: number, d: number) {
  m.soft(0,-.7,0,w-.25,.26,d-.25,0x406286)
  m.soft(0,-.54,0,w-.1,.13,d-.1,blue)
  m.soft(0,-.26,0,w,.5,d,0xcedbe6)
  m.soft(0,-.08,0,w-.18,.16,d-.18,0xe5ecf1)
}

function warehouse(m: Kit) {
  m.at(dock-4,road,yardZ+5.5,0,()=>foundation(m,30,29))
  m.at(dock-4,road,yardZ,0,()=>{
    // Fluted cladding, metal seam roof and intake fans.
    m.add('stone',0,2.5,-1.4,23,5,11,0xe0e7ed)
    m.box(0,6,-1.45,23.15,2,11.18,blue)
    for(const s of [-1,1]) {
      for(let z=-6.8;z<4;z+=.61)
        m.add('metal',s*11.53,2.5,z,.12,4.95,.063,steel)
      m.box(s*11.56,.23,-1.42,.16,.46,11,frame)
      m.box(s*11.61,4.96,-1.42,.14,.14,11.16,frame)
      for(let i=0;i<6;i++) m.box(s*11.64,3.22,-5.64+1.63*i,.1,1.33,1.49,0x345875)
    }
    m.box(0,7.04,-1.45,23.6,.26,11.62,0x607991)
    for(let x=-11.6;x<12;x+=1.16) m.box(x,7.21,-1.45,.065,.084,11.62,0x415670)
    for(const x of [-8,-3.5,8]) {
      m.add('metal',x,7.6,-4,3.52,.83,2.4,steel)
      for(let j=0;j<10;j++) m.box(x-1.49+j*.33,7.6,-2.78,.21,.44,.043,frame)
      for(const s of [-1,1]){
        m.post(x+s*.82,8.02,-4,1.32,.104,frame)
        m.post(x+s*.82,8.1,-4,.27,.12,steel)
        for(let j=0;j<5;j++) m.box(x+s*.82,8.086,-4,.049,.07,1.27,steel,j*Math.PI/5)
      }
    }
    m.box(0,4.98,4.09,23.2,.103,.17,frame)
    sign(m,'VNPT   /   DISPATCH',-1.7,6.01,4.23,12.5,1.52)
    for(const x of [-10.5,-4.7,1.1,6.9,10.5]) {
      m.box(x,6.81,4.4,.44,.13,.71,ink)
      m.add('glow',x,6.73,4.66,.37,.04,.17,cream)
    }
    for(const x of [-13,13]) {
      for(const z of [-3,4,11]){
        m.soft(x,.17,z,2.66,.34,3.63,steel)
        m.box(x,.34,z,2.36,.044,3.33,0x688353)
        m.library.props.at('tree',dock-4+x,road+.36,yardZ+z,1.08,z)
        m.shade(x,z,5,5)
      }
    }
    for (let j=0;j<6;j++) m.box(9.8,.016,16.2+j*.41,3.48,.016,.19,cream)
    for (let j=-5;j<=5;j++) m.box(2.3*j,.014,17.25,1.28,.016,.09,steel)
  })
}

// The landings stay with the district as it fades, leaving just the active
// work area at each stop. Build these before batching the district gardens.
export function tourLandings(library: Library) {
  const plaza = new Kit(library)
  for (const x of [lineX, dock - 4]) {
    const assembly = x === lineX
    const front = assembly ? 5.3 : 14.5
    const path = 23 - front
    plaza.at(x,grade,0,0,()=>{
      plaza.add('stone',0,.075,0,41,.14,45,0xd7e0e5)
      plaza.box(0,.155,front+path/2,assembly ? 7 : 20,.04,path,assembly ? 0xacc0ca : 0x687785)
      if (assembly) {
        for (let i=0;i<4;i++) {
          plaza.box(0,.21+i*.18,front+1.84-i*.51,7.5,.18,.56,0xc5d1de)
        }
      } else {
        for(const lane of [-6,0,6]) plaza.box(lane,.188,19,.11,.02,7,cream)
      }
      for (const side of [-1,1]) {
        const strip = assembly ? 12.8 : 17.64
        for (const z of [-14,-5,4,13]) {
          plaza.soft(strip*side,.32,z,assembly ? 6 : 3.8,.39,8.2,0xc3d0d6)
          plaza.soft(strip*side,.54,z,assembly ? 5.7 : 3.5,.11,7.91,0x739457)
          library.terraces.at('canopy',x + strip*side,grade+.54,z,1.58,z)
          plaza.shade(strip*side+1.12,z-1.15,6.8,7,.61)
        }
        if (assembly) {
          plaza.soft(side*5,.31,-13,9,.36,6.3,0xb1bdc5)
          plaza.soft(side*5,.52,-13,8.75,.09,6.05,0x849f68)
        }
        for (const z of [front+3,21]) {
          const post = (assembly ? 4.3 : 11.5)*side
          plaza.post(post,2.3,z,.13,4.6,frame)
          plaza.soft(post,4.6,z,.52,.14,1.24,steel)
          plaza.add('glow',post,4.52,z,.46,.06,1.16,cream)
        }
      }
    })
  }

  const landing = new Kit(library)
  officePlate(landing)
  // The meeting room sits on a raised floor over the office slab.
  landing.box(0,1.85,-8.3,12,3.7,5.5,0xc9d9e1)
  landing.box(0,3.7,-8.3,12.3,.19,5.8,0x7894af)
  for (const side of [-1,1]) {
    landing.box(side*2.6,1.56,-5.5,2.82,3.12,.19,ink)
    for (const door of [-1,1]) landing.box(side*2.6+door*.62,1.47,-5.39,1.2,2.94,.09,steel)
    landing.add('glow',side*2.6,3.31,-5.43,1.41,.12,.11,0x6ce3ff)
    for (const z of [-5,0,5]) {
      landing.soft(side*12,.4,z,1.97,.8,4.7,cream)
      landing.soft(side*12,.88,z,1.82,.21,4.57,0x678b51)
      library.terraces.at('shrub',side*12,.09,z,4.32,z)
    }
  }
  const deck = landing.build('VNPT office landing')
  deck.position.y = -.84
  const sites = plaza.build('Factory courtyards')
  sites.add(deck)
  return sites
}

function assembly(library: Library, scene: T.Scene) {
  const m = new Kit(library)
  m.at(lineX,road,lineZ,0,()=>{
    m.at(0,0,-1.28,0,()=>foundation(m,17,10.6))
    for (const s of [-1,1]) {
      plant(m,s*7.26,2.4,1.42)
      for (let k=0;k<6;k++) m.box(s*(4.37+.34*k),.017,2.53,.144,.018,.7,amber,.52)
      m.box(s*7.9,.022,-1.3,.08,.024,7.58,steel)
      m.box(s*7.61,3.19,-5.39,.25,6.38,.43,frame)
    }
    m.box(0,6.29,-5.43,15.6,.22,.66,frame)
    m.box(0,4.36,-5.43,15.6,.27,.39,blue)
    sign(m,'VNPT   /   ASSEMBLY',0,5.37,-5.09,7.28,1.33)
    // Gantry and service platform behind the line, seen through the machines.
    m.box(0,2.12,-5.42,15.32,4.24,.23,0xcbd6e0)
    for(let i=-9;i<=9;i++) {
      m.add('metal',i*.8,2.12,-5.26,.079,4.24,.18,steel)
      m.box(i*.8,5.35,-5.54,.74,1.65,.25,0x375779)
      m.add('pane',i*.8,5.35,-5.34,.69,1.58,.09,0x9cd2eb)
    }
    m.box(0,3.75,-4.1,15,.24,2.59,frame)
    for(let x=-7;x<=7;x++) m.post(x,4.34,-2.87,.06,1.12,amber)
    for(const y of [4.31,4.9]) m.box(0,y,-2.87,14,.064,.073,amber)
    for(const s of [-1,1]) {
      m.box(s*6.46,1.84,-3.55,.28,3.68,.29,frame)
      m.box(s*6.46,.63,-3.55,.31,1.26,.32,amber)
      m.box(s*6.46,.096,-3.55,.67,.19,.6,steel)
      const x=s*4.4
      // Parts stores with labelled bins, pallet rails and corner guards.
      for(const dx of [-1.49,1.49]) m.box(x+dx,1.74,-4,.125,3.48,1.68,blue)
      for(let j=0;j<3;j++){
        m.box(x,.22+j*1.07,-4,3,.14,1.74,amber)
        for(let k=0;k<3;k++) {
          const u=x+.92*(k-1), y=.66+j*1.07
          m.soft(u,y,-3.96,.85,.68,1.36,(k+j)%3 ? 0x849eb8 : 0xe7ad69)
          m.box(u,y,-3.27,.41,.19,.04,cream)
          m.box(u-.06,y,-3.24,.2,.063,.015,frame)
        }
      }
      m.box(s*3.5,2.21,-2.08,.29,4.44,.47,frame)
      m.add('metal',s*3.5,2.21,-1.8,.13,4.42,.14,steel)
      m.box(s*3.5,.47,-2.08,.48,.94,.61,amber)
      // Scanning arches hide the transfer to the return belt.
      const scanner = s*5.94
      m.soft(scanner,2.93,0,2.5,.74,2.26,blue)
      m.soft(scanner,3.29,0,2.22,.08,1.94,steel)
      for (let k=0;k<8;k++) m.box(scanner-.76+k*.216,3.34,0,.093,.034,1.15,frame)
      sign(m,s < 0 ? '01   BUILD' : '02   TEST',scanner,2.96,1.12,1.87,.43)
      m.box(scanner,1.6,1.14,1.96,1.58,.063,ink)
      m.box(scanner,1.61,1.19,1.73,1.34,.05,0x1b4164)
      // Status lamps, inspection window and a strip of indicator lights.
      for (let k=0;k<4;k++) {
        m.add('glow',scanner-.55+k*.36,.56,1.15,.23,.068,.045,k===3?amber:0x54ecdc)
        m.box(scanner-.62+k*.42,1.61,1.22,.072,1.31,.044,0x255376)
      }
      m.add('glow',scanner,1.44,1.25,1.65,.042,.027,0x6deaff)
      for (const edge of [-1,1]) m.box(scanner+edge*1.12,1.4,1.14,.12,2.48,.12,steel)
      for(const z of [-.99,.99]) {
        m.add('metal',s*5.94,1.34,z,2.44,2.68,.15,steel)
        m.box(s*5.94,1.57,z*1.09,2.27,1.94,.068,0x213b5b)
        m.add('glow',s*4.71,1.67,z*.9,.047,1.92,.049,0x66efff)
      }
      m.box(s*5.94,1.59,0,.12,2.21,1.91,ink)
      m.box(0,.016,s*1.51,13,.02,.094,amber)
    }
    m.add('metal',0,4.3,-2.06,7.5,.37,.58,steel)
    m.box(0,4.27,-1.73,7.46,.17,.08,blue)
    m.add('glow',0,4.09,-1.91,6.5,.055,.12,cream)
    rollers(m,-6.01,6.01,0,beltHeight)
    m.soft(1.13,.71,-2.17,1.54,1.4,.86,0x344968)
    m.soft(1.13,1.42,-2.17,1.72,.105,1.04,0xe5ebf3)
    m.box(1.13,.75,-1.73,1.23,.86,.04,blue)
    screen(m,1.13,-2.39,1.49,1.6,2,-.24)
    for(let i=0;i<5;i++) m.post(.72+i*.19,1.5,-1.83,.105,.063,i===4 ? 0xf54829:frame)
    plant(m,-2.53,-2.77,1.42)
    plant(m,2.78,-2.54,1.27)
  })
  const taskLight = new T.PointLight(0xeaf7ff,52,10)
  taskLight.position.set(lineX+.3,road+4.55,lineZ+1.88)
  const crane = new Kit(library)
  crane.soft(0,0,0,.91,.59,.87,cream)
  crane.box(0,0,.453,.71,.28,.04,blue)
  crane.add('metal',0,-.61,0,.149,.81,.14,steel)
  crane.soft(0,-1.09,0,.71,.21,.32,amber)
  for(const s of [-1,1]) crane.box(.27*s,-1.32,0,.108,.35,.26,frame)
  const grip = crane.build('Assembly gantry')
  scene.add(taskLight,grip,m.build('VNPT manufacturing plant'))
  return grip
}

function office(library: Library, scene: T.Scene) {
  const m = new Kit(library)
  const centre = 5.64
  const h = 4.38
  for (const [r, y, thickness, color] of [
    [7.26,-.7,.26,0x406286], [7.34,-.54,.13,blue], [7.37,-.25,.5,0xe4edf4],
    [6.56,.002,.004,0x759fbd], [6.49,.006,.006,0xaac5d9],
  ]) {
    const floor = new T.Mesh(new T.CylinderGeometry(r, r, thickness, 96),
      new T.MeshStandardMaterial({ color, roughness: .58 }))
    floor.position.set(0, y, centre)
    floor.receiveShadow = true
    m.group.add(floor)
  }
  // A pair of visitor seats on the open side of the circular studio.
  for (const side of [-1,1]) {
    m.prop('armchair', side*1.83,.018,10.05,1.38,-side*1.26)
    m.shade(side*1.83,10.05,2.34,2.01,.027)
  }
  m.shade(0,10.09,2.52,2.07,.022)
  m.post(0,.25,10.09,.68,.5,ink)
  m.post(0,.53,10.09,1.65,.096,0xc69262)
  plant(m,.27,10.04,.37,.58)
  m.box(-.34,.63,10.12,.44,.098,.58,blue,.26)
  m.at(0, 0, centre, 0, () => {
    arc(m, 6.78, -1.45, 2.9, 12, (width, i) => {
      m.add('pane', 0, h/2, 0, width, h, .051, 0x63b4e5)
      m.post(width/2, h/2, 0, .072, h, frame)
      if (i === 11) m.post(-width/2, h/2, 0, .072, h, frame)
      m.box(0, 1.1, 0, width, .057, .068, 0xd9f3ff)
      m.box(0, .067, 0, width, .134, .124, frame)
      m.add('metal', 0, h - .075, 0, width, .15, .135, steel)
    })
    arc(m, 6.6, -.34, .68, 19, (width) => {
      m.add('oak', 0, h/2, 0, width * .65, h, .132, 0xc58d5b)
    })
    arc(m, 6.66, -1.45, 2.9, 24, (width) => {
      m.box(0, h - .46, 0, width + .015, .11, .174, frame)
      m.add('glow', 0, h - .529, 0, width + .011, .038, .164, 0xfff0cc)
    })
  })
  m.soft(0, 2.06, -.72, 3.82, 1.2, .33, 0x103e65)
  sign(m, 'VNPT', 0, 2.06, -.49, 3.64, 1.03, '#f0faff')
  m.at(-3.85, 0, .69, .65, () => {
    m.box(0, 2.08, -.22, 3.38, 2.02, .36, 0xe5edf1)
    board(m, 0, 0, 0, 3.28)
  })
  m.at(3.85, 0, .69, -.65, () => {
    m.soft(0, .29, 0, 3.41, .58, .74, cream)
    m.add('oak', 0, .61, 0, 3.44, .06, .77, 0xe2b17d)
    screen(m, 0, 0, .64, 3, 2)
  })
  for (const s of [-1, 1]) {
    shelf(m, s * 5.68, 3.09, -s * 1.14, 2.56, true)
    plant(m, s * 5.96, 7.85, 1.44)
    plant(m, s * 1.91, 2.67, 1.12)
  }
  const sunlight = new T.PointLight(0xffe6be, 36, 12)
  sunlight.position.set(1, 2.96, 7.6)
  scene.add(sunlight)
  return m
}

function truck(library: Library) {
  const m = new Kit(library)
  const tire = 0x16191d, pearl = 0x1b50cf
  m.shade(4.1,0,10.15,3.57)
  m.shade(4.1,0,8.55,2.36)
  m.box(4.12,.54,0,8.11,.26,1.51,ink)
  m.add('metal',3.34,.735,0,6.68,.13,1.98,steel)
  m.box(3.35,2.91,0,6.75,.09,2.06,0xc1cbd5)
  for(const s of [-1,1]) {
    m.add('metal',3.35,2.96,1.022*s,6.75,.067,.056,steel)
    for(const x of [.12,6.51]) m.box(x,1.91,s*1.032,.054,1.97,.052,0xbdcbe0)
    for(let i=0;i<7;i++) m.box(.33+i, .97, s*1.042,.27,.079,.041,i===0?0xed4950:amber)
  }
  m.box(6.68,1.86,0,.09,2.12,2,blue)
  m.at(2.8,0,0,0,()=>{
    m.soft(4.83,.987,0,1.82,.73,1.96,pearl)
    m.soft(4.68,1.67,0,1.43,1.16,1.91,0x19324d)
    m.soft(4.62,2.32,0,1.54,.22,2,pearl)
    m.soft(4.41,2.59,0,1.12,.42,1.88,pearl)
    m.box(4.54,2.65,0,1.21,.33,1.79,pearl,0,0,-.29)
    m.box(5.39,2.23,0,.24,.09,2.04,ink)
    m.add('pane',5.497,1.79,0,.025,.78,1.64,0x89c5f9)
    m.soft(5.74,.63,0,.21,.24,2.01,ink)
    m.box(5.748,1,0,.05,.43,1.27,ink)
    for(let i=0;i<4;i++) m.add('metal',5.78,.83+i*.092,0,.04,.028,1.17,steel)
    m.soft(5.46,1.78,0,.055,.81,1.73,0x11233d)
    m.box(5.51,1.39,0,.053,.054,1.73,frame)
    m.box(5.86,.645,0,.028,.119,.49,amber)
    m.box(5.51,1.38,.41,.047,.035,.63,ink)
    m.box(5.51,1.38,-.41,.047,.035,.63,ink)
  })
  const wheels: T.Group[] = []
  for(const s of [-1,1]){
    m.box(3.31,1.86,s*.985,6.66,2.1,.08,blue)
    m.box(3.31,1.09,s*1.031,6.64,.085,.016,0x75cdff)
    m.box(3.31,.843,s*1.04,6.67,.119,.046,steel)
    m.at(2.8,0,0,0,()=>{
      m.box(4.11,1.81,s*.967,.25,.99,.09,pearl)
      m.box(5.35,1.81,s*.967,.083,.99,.09,pearl)
      m.soft(4.69,1.29,s*.976,1.34,.41,.061,pearl)
      m.box(4.34,1.36,s*1.017,.25,.063,.04,ink)
      m.box(4.92,.68,s*1.01,1.48,.11,.064,ink)
      m.box(4.22,1.02,s*.986,.54,.031,.058,0x76d1fc)
      m.add('metal',4.6,.49,s*.99,.64,.08,.097,steel)
      m.soft(5.738,1.11,.77*s,.118,.22,.27,cream)
      m.box(5.744,.898,.77*s,.099,.07,.245,amber)
      m.post(5.18,1.74,s*1.105,.043,.45,frame,Math.PI/2)
      m.soft(5.16,1.8,s*1.28,.19,.37,.17,frame)
    })
    m.box(.045,1.88,s*1.023,.078,2.13,.082,steel)
    m.box(.038,.69,s*.753,.09,.18,.31,0xca3030)
    for(const x of [.88,1.87,7.72]){
      const wheel = new Kit(library)
      wheel.post(0,0,0,.874,.36,tire,Math.PI/2)
      wheel.post(0,0,s*.18,.57,.045,steel,Math.PI/2)
      wheel.post(0,0,s*.21,.29,.068,ink,Math.PI/2)
      for(let i=0;i<6;i++)
        wheel.post(.19*Math.cos(i*tau/6),.19*Math.sin(i*tau/6),s*.225,.061,.055,frame,Math.PI/2)
      const pivot = wheel.build('Wheel')
      pivot.position.set(x,.44,s*.89)
      wheels.push(pivot)
      m.group.add(pivot)
    }
  }
  for(const s of [-1,1]) {
    m.panel('trailer-livery',3.31,2,s*1.036,6.14,1.54,g=>{
      g.fillStyle='#f0faff'
      g.fillRect(0,0,512,288)
      g.scale(1,2.24)
      drawWordmark(g,161,64,264)
      g.fillStyle='#005693'
      g.fillRect(316,35,2,59)
      g.font='bold 20px Inter Variable, sans-serif'
      g.fillText('AGENT',341,60)
      g.fillText('DELIVERY',341,88)
    },s>0?0:Math.PI)
  }
  const body=m.build('Electric delivery truck')
  return { body, wheels }
}

function dispatch(library: Library, scene: T.Scene) {
  const m = new Kit(library)
  warehouse(m)
  m.at(dock,road,yardZ+4.16,0,()=>{
    for(let i=0;i<3;i++){
      const x = (i-2)*5.8
      m.box(x,2.21,.01,4.41,4.46,.28,ink)
      m.box(x,4.36,.33,4.62,.37,.83,frame)
      for(let k=0;k<21;k++) {
        if(i===2 && k<16) continue
        m.add('metal',x,.11+.194*k,.21,3.85,.169,.11,0x8997a9)
      }
      sign(m,'0'+(i+1),x,4.67,.23,.86,.44,'#1c2f4a')
      for(const side of [-1,1]){
        m.box(x+side*2.07,2.07,.37,.32,4.14,.61,0x273648)
        m.post(x+side*2.08,.57,1.12,.18,1.14,amber)
        for(const y of [.64,.92]) m.post(x+side*2.08,y,1.12,.186,.126,ink)
        m.box(x+side*1.96,.014,6.42,.078,.023,9.18,cream)
      }
      m.box(x+2.37,2.11,.29,.24,.72,.21,frame)
      for(let k=0;k<3;k++) m.add('glow',x+2.37,2.32-k*.21,.403,.116,.124,.05,
        i===2 && k===2 ? 0x29ffc0 : k===0 && i<2 ? 0xff6255 : ink)
      m.add('glow',x,4.14,.62,3.64,.058,.145,cream)
      m.shade(x,1.72,5.4,4.9)
    }
    for(const x of [-8.7,-2.9,2.9]) {
      for(let k=0;k<16;k++) m.box(x,.018,2.1+k*.54,1.36,.018,.107,amber,.47)
    }
    // Trim a service door and protect the pedestrian walkway beside bay 03.
    m.box(5.3,1.52,.02,1.91,3.04,.19,frame)
    m.box(5.3,1.47,.15,1.69,2.92,.12,steel)
    m.box(5.3,2.12,.23,1.26,.77,.07,0x2a4663)
    m.box(5.94,1.24,.26,.088,.42,.11,frame)
    m.add('stone',5.88,.109,5.77,3.57,.21,11.36,0xebe9e4)
    for(let k=0;k<6;k++) m.post(4.36,.75,1.76+1.84*k,.089,1.14,frame)
    for(const y of [.7,1.32]) m.box(4.36,y,6.36,.085,.07,9.24,frame)
    m.post(7,2.03,8.8,.134,4.06,frame)
    m.box(6.97,4.05,8.8,.32,.16,1.05,frame)
    m.add('glow',6.97,3.96,8.8,.26,.05,.93,cream)
    m.at(0,0,0,-Math.PI/2,()=>rollers(m,.42,3.83,0,.8))
    for(const s of [-1,1]) m.add('metal',s*.85,1.51,2.09,.14,3.02,.15,steel)
    m.box(0,3.04,2.09,1.88,.19,.4,blue)
    for(let i=0;i<4;i++){
      const x=1.52+(i%2)*.77, z=2.03+Math.floor(i/2)*.79
      m.box(x,.43,z,.74,.86,.75,0xd59652)
      m.box(x,.864,z,.134,.018,.764,0xffcc82)
      m.box(x,.55,z+.382,.31,.19,.017,cream)
    }
  })
  const press = new Kit(library)
  press.post(0,.61,0,.103,1.22,steel)
  press.soft(0,.09,0,.69,.18,.64,frame)
  press.box(0,.073,.321,.51,.055,.018,amber)
  const ram=press.build('Carton sealer')
  const c = new Kit(library)
  const kraft = 0xc38141
  c.box(0,.02,0,.94,.04,.79,kraft)
  for (const s of [-1,1]) {
    c.box(.456*s,.407,0,.028,.82,.79,kraft)
    c.box(0,.407,.384*s,.93,.82,.025,0xe4a35f)
  }
  c.box(0,.4,.401,.112,.8,.008,0xb4793c)
  c.box(.237,.49,.405,.257,.25,.012,cream)
  for(let i=0;i<8;i++) c.box(.14+.024*i,.509,.414,i%3?.009:.016,.093,.008,ink)
  c.shade(0,0,1.24,1,.005)
  const carton = c.build('Transit carton')
  const top = new Kit(library)
  top.box(0,0,0,.987,.11,.85,0xe6a153)
  top.box(0,0,0,.114,.118,.86,0xb4793c)
  const lid=top.build('Carton lid')
  const {body,wheels}=truck(library)
  body.rotation.y = -Math.PI/2
  for(let i=1;i<=2;i++){
    const parked = body.clone()
    parked.position.set(dock-i*5.8,road,yardZ+4.86)
    scene.add(parked)
  }
  scene.add(m.build('Dispatch yard'),ram,carton,lid,body)
  return (seconds:number) => {
    const t = (seconds / 13 + .23) % 1
    const slide = (a:number,b:number) => smooth(t,a,b)
    const z = yardZ+4.94+1.31*slide(.01,.24)+2.91*slide(.52,.71)
    const travel = 2.4*(slide(.72,1) + 1-slide(0,.2))
    body.position.set(dock,road,yardZ+truckZ+travel)
    for(const pivot of wheels) pivot.rotation.z = -travel/.437
    carton.position.set(dock,road+.804,z)
    carton.visible = t < .704 && t > .012
    const drop = slide(.37,.45)
    lid.position.set(dock,road+2.68-drop*1.02,z)
    lid.visible = t >= .25 && carton.visible
    ram.position.set(dock,road+2.74-1.02*(drop-slide(.46,.515)),yardZ+6.25)
    return { z, y:road+1.16+.75*(1-slide(.26,.37)), visible:carton.visible }
  }
}

function productionHead(batch: Instances, color: number, style: number, packed = false) {
  const head = new T.Group()
  const eyes = robotHead(batch,head,color,style%3)
  if(!packed) {
    // A machined carrier seats the shell on the rollers.
    batch.robotPart(head,0,-.293,0,.64,.05,.51,ink)
    batch.robotPart(head,0,-.32,0,.79,.044,.58,steel)
    batch.robotPart(head,0,-.323,.29,.32,.012,.01,color,'light')
  }
  return { head, blink(phase:number) {
    const blink = Math.max(0,Math.cos(phase*1.42+.93))**85
    for (const eye of eyes) eye.scale.y=.144*(1-.92*blink)
  } }
}

export function stations(library: Library, scene: T.Scene) {
  const m = office(library,scene)
  const batch = new Instances(library.art,true)
  const worker = (id:string,i:number,x:number,y:number,z:number,yaw:number) => {
    const actor = pixelWorker((p,...v)=>batch.robotPart(p,...v,'pixel'),mascots[id],i)
    actor.root.position.set(x,y,z)
    actor.root.rotation.y=yaw
    m.shade(x,z,1.8,1.26,y+.032)
    return actor
  }
  const staff = ['kai','mia','nova'].map((id,i)=>{
    const x=(i-1)*3.61-.35, z=i===1 ? 6.07 : 5.15, yaw=1.56
    const person = worker(id,i,x,deskLevel,z,yaw)
    person.root.scale.setScalar(1.18)
    m.at(x,deskLevel,z,yaw,()=>desk(m,0,.937,i===0?2:1))
    return person
  })
  const iris = worker('iris',3,lineX-1.62,road,lineZ-1.95,.54)
  const jude = worker('jude',4,dock-1.34,road,yardZ+5.77,.43)
  iris.root.scale.setScalar(1.58)
  jude.root.scale.setScalar(1.26)
  const grip = assembly(library,scene)
  const pack = dispatch(library,scene)
  const units = [0x009b93,0x8756ed,0xffa12f,blue,0x009b93,0x8756ed].map((color,i)=>{
    const unit = productionHead(batch,color,i)
    unit.head.scale.setScalar(headScale)
    return unit
  })
  const shipment = productionHead(batch,blue,units.length,true)
  shipment.head.rotation.y=.55
  const cast = new T.Group()
  library.props.addTo(cast)
  batch.addTo(cast)
  scene.add(cast)
  scene.add(m.build('Engineering suite'))
  return (time:number, deliveryTime:number,camera:T.Camera)=>{
    grip.position.set(lineX+1.66+.98*Math.sin(time),road+4.19-.26*Math.cos(time*2),lineZ-1.65)
    for(const [i,actor] of staff.entries()){
      actor.pose(time*3+i,true)
      actor.head.rotation.x -= .093
      actor.head.rotation.y -= .08
      for(const { arm, sleeve, s } of actor.limbs) {
        arm.rotation.x = -1.55 + .045*Math.sin(time*9+s+i)
        sleeve.rotation.x = -.18 + .095*Math.sin(time*11+s*2+i)
      }
    }
    for(const actor of [iris,jude]){
      actor.pose(time*1.57,false,1,0)
      actor.head.rotation.y+=.15*Math.cos(time)
      actor.limbs[1].arm.rotation.x=-.97+.31*Math.sin(time*2)
      actor.limbs[1].arm.rotation.z=.65
    }
    const cargo = pack(deliveryTime)
    shipment.head.position.set(dock,cargo.y,cargo.z)
    shipment.head.scale.setScalar(cargo.visible ? .87 : 0)
    shipment.blink(time)
    units.forEach(({head,blink},i)=>{
      const belt = (time*.45+i*beltLength/units.length+.12)%beltLength - beltLength/2
      // The carrier bottom is .342 below the head's local origin.
      head.position.set(lineX+belt,road+beltHeight+.342*headScale,lineZ)
      head.rotation.y=.38
      blink(time+i)
    })
    library.props.tick(camera)
    batch.tick(camera)
  }
}
