// Seamless, low-frequency noise. Read it twice at different scales to bend
// the light into wisps without putting any moving element under the cursor.
function makeNoiseTile(){
 const tile=new Float32Array(256*256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
   const a=x*Math.PI/128,b=y*Math.PI/128;
   tile[256*y+x]=.5+.134*Math.sin(3*a+b)+.119*Math.cos(2*a-3*b)
      +.096*Math.sin(a+4*b+2.4)+.057*Math.cos(5*a-2*b+1.2)+.042*Math.sin(4*a+5*b);
 }
 return (u,v)=>{
   const x=u*256,y=v*256,i=Math.floor(x),j=Math.floor(y);
   const a=i&255,b=(i+1)&255,row=(j&255)*256,next=((j+1)&255)*256;
   return lerp(lerp(tile[row+a],tile[row+b],x-i),lerp(tile[next+a],tile[next+b],x-i),y-j);
 };
}

// A pointer bends the existing wisps locally. Their motion continues on
// the same clock when the pointer stops or leaves the page.
function createLightField(paper,haze){
 const w=paper.width=haze.width=144,h=paper.height=haze.height=90;
 const pen=paper.getContext('2d'),image=pen.createImageData(w,h);
 const film=haze.getContext('2d'),veil=film.createImageData(w,h);
 const data=image.data,noise=makeNoiseTile();
 veil.data.fill(255);
 const field={w,h,mask:new Uint8Array(w*h),version:0,paint,reveal:1,
              bounds:new Float32Array([0,0,1,1]),mouse:new Float32Array(2)};
 let last=-Infinity;
 function paint(now,aspect,mx,my,refresh,touch,onGlass){
   if(!refresh && now-last<1000/32)return;
   last=now;
   // One ambient cycle lasts about 33 seconds. Pointer and scroll easing
   // stay on the unscaled animation clock.
   const t=now*.001*.30;
   const drift=t*.1;
   // Sample a full sweep on narrow phones as well as wide screens.
   const sweep=Math.max(aspect,1.28);
   const cx=.5+.5*mx,cy=.5+.5*my;
   // Change the spacing independently of the ambient clock and scroll.
   const density=1.11,radius=.25*Math.min(aspect,1);
   for(let j=0,n=0;j<h;j++){
      const v=(j+.5)/h,dy=(v-cy)/radius;
      for(let i=0;i<w;i++,n++){
         const u=(i+.5)/w,dx=(u-cx)*aspect/radius;
         const pull=touch*(1-ramp(.005,1,dx*dx+dy*dy));
         const fx=u*sweep*.5*density-0.52*pull*(.094*dx+.055*dy);
         const fy=(1-v)*.5*density+0.52*pull*(.094*dy-.055*dx);
         const bend=noise(fx-drift,fy-drift);
         const fog=.78*noise(fy*bend+.18,fx*bend+.45)
                  +.46*noise(fx-.73*drift,fy-.49*drift+.24)-.12;
         const edge=Math.min(1,Math.sqrt(((u-.5)*sweep)**2+(v-.5)**2));
         const silk=pull>0?pull*(.6+.4*Math.sin(25*bend+dx*5-dy*3)):0;
         const bright=clamp(ramp(.42,.8,fog)+silk*.32);
         const cool=clamp((1-ramp(.16,.71,fog))*(.56+.44*edge)*(1-.28*silk)+.24*(pull-silk));
         const offset=n*4;
         // Pale blue shadows make white highlights visible against white.
         data[offset]=255-79*cool;
         data[offset+1]=255-49*cool;
         data[offset+2]=255-11*cool;
         data[offset+3]=255*(.46*cool+.89*bright*(.42+.58*edge));
         veil.data[offset+3]=46*bright*edge+12*silk;
         if(!onGlass)continue;
         // Let individual areas of the glass come in and out of focus.
         const x=(u-mx*.014)*aspect,y=v-my*.014;
         const focus=noise(x*.73-.044*t+0.04*pull*dy,y*.73+.029*t-0.04*pull*dx);
         const glass=ramp(.49,.67,focus);
         field.mask[n]=255*lerp(glass,ramp(.10,.59,silk),0.38*pull);
      }
   }
   pen.putImageData(image,0,0);
   film.putImageData(veil,0,0);
   field.version++;
 }
 return field;
}
const lightField=createLightField(document.querySelector('#light-field'),document.querySelector('#haze'));

const portraitCanvas=document.querySelector('#portrait'),portraitImage=document.querySelector('.fallback');
let portrait=null;
const figureReady=Promise.all([import('./assets/figure.js'),brandReady,microsoftReady])
 .then(([{makeFigure}])=>makeFigure(portraitCanvas,portraitImage,[...cards,...productCards],drawPanel,lightField))
 .then(render=>{portrait=render}).catch(error=>{console.warn(error.message)});

const field=document.querySelector('#particles'),ctx=field.getContext('2d');
let seed=32;
function noise(){seed=seed*16807%2147483647;return seed/2147483647}
const sparks=Array.from({length:640},()=>[noise(),noise(),noise(),noise()]);
// A small atlas of ink dots keeps all transition frames reversible and
// avoids rebuilding hundreds of paths per frame. It is never shown at rest.
const atlas=document.createElement('canvas');
atlas.width=16*32;atlas.height=3*32;
const stamp=atlas.getContext('2d');
for(let tint=0;tint<3;tint++)for(let i=0;i<16;i++){
  const r=i/15,x=i*32,y=tint*32;
  stamp.save();stamp.beginPath();stamp.rect(x,y,32,32);stamp.clip();
  stamp.fillStyle=['#1053f6','#348aff','#6ac6ff'][tint];
  stamp.beginPath();stamp.rect(x,y,32,32);
  stamp.moveTo(x+16+22*(1-r),y+16);stamp.arc(x+16,y+16,22*(1-r),0,Math.PI*2);
  stamp.fill('evenodd');
  stamp.restore();
}
function framePulse(pen,x,y,w,h,phase,strength,step){
 if(strength<=.004||w<2||h<2)return;
 const r=Math.min(w,h)*.172;
 const reach=step*2.18;
 // Equal pitch across adjacent panels keeps the square samples on one grid.
 const left=Math.floor((x-w/2-reach)/step),right=Math.ceil((x+w/2+reach)/step);
 const top=Math.floor((y-h/2-reach)/step),bottom=Math.ceil((y+h/2+reach)/step);
 for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++){
    const u=(i+.5)*step-x,v=(j+.5)*step-y;
    const ax=Math.abs(u)-w/2+r,ay=Math.abs(v)-h/2+r;
    const d=Math.sqrt(Math.max(ax,0)**2+Math.max(ay,0)**2)+Math.min(Math.max(ax,ay),0)-r;
    if(Math.abs(d)>reach)continue;
    const grain=sparks[Math.abs(i*53+j*17)%sparks.length][0];
    const pass=phase*1.72-.36-(u/w+.5)*.64-(.5-v/h)*.36;
    const local=1-ramp(.048,.4,Math.abs(pass));
    const amount=(1-ramp(.07,1,Math.abs(d)/reach))*(.28+.86*local)*strength;
    const tone=clamp(amount*(.82+.57*grain));
    if(tone<.048)continue;
    pen.globalAlpha=clamp(tone*1.29)*.94;
    const type=grain>.87?2:grain>.41?1:0;
    pen.drawImage(atlas,Math.round(tone*15)*32+1,type*32+1,30,30,i*step,j*step,step+.4,step+.4);
 }
}
// Paint the border inside each moving element. Its local pixels share
// exactly the element's tilt, scale and position in either scroll direction.
function makeEdge(el){
 const canvas=document.createElement('canvas');
 canvas.className='pulse';canvas.setAttribute('aria-hidden','true');
 const pen=canvas.getContext('2d');
 el.appendChild(canvas);
 let painted=false;
 return (phase,step)=>{
    if(phase<=0||phase>=1){
       if(painted){pen.clearRect(0,0,canvas.width,canvas.height);painted=false}
       return;
    }
    const w=el.offsetWidth,h=el.offsetHeight;
    const pad=Math.ceil(step*2.4);
    const pw=w+2*pad,ph=h+2*pad;
    if(canvas.width!==pw||canvas.height!==ph){
       canvas.width=pw;canvas.height=ph;
       canvas.style.cssText='left:'+(-pad-1)+'px;top:'+(-pad-1)+'px;width:'+pw+'px;height:'+ph+'px';
    }
    pen.clearRect(0,0,pw,ph);painted=true;
    const strength=ramp(0,.32,phase)*(1-ramp(.55,1,phase));
    framePulse(pen,pw/2,ph/2,w,h,phase,strength,step);
 };
}
// Reuse the scene's blue tiles for a reversible wipe on the projected card.
// The mask and tile front share the same coordinates in both aspect ratios.
function createPromptWipe(canvas,views){
 const pen=canvas.getContext('2d'),w=canvas.width,h=canvas.height,cell=20;
 let previous=-1;
 return position=>{
   if(position===previous)return;
   previous=position;
   const index=Math.min(Math.floor(position),views.length-2);
   const progress=position-index,offer=views[index],prompt=views[index+1];
   for(const view of views)if(view!==offer&&view!==prompt)view.style.visibility='hidden';
   pen.clearRect(0,0,w,h);
   const rest=progress===0||progress===1;
   canvas.style.visibility=rest?'hidden':'visible';
   offer.style.visibility=progress===1?'hidden':'visible';
   prompt.style.visibility=progress===0?'hidden':'visible';
   if(rest){
     offer.style.clipPath=prompt.style.clipPath='none';
     return;
   }
   const center=progress*1.40-.20,skew=.046;
   const top=(center+skew)*100+'%',bottom=(center-skew)*100+'%';
   offer.style.clipPath='polygon('+top+' 0,100% 0,100% 100%,'+bottom+' 100%)';
   prompt.style.clipPath='polygon(0 0,'+top+' 0,'+bottom+' 100%,0 100%)';
   const x=center*w,slope=2*skew*w/h;
   const glow=pen.createLinearGradient(x-184,h/2-184*slope,x+184,h/2+184*slope);
   glow.addColorStop(0,'#58baff00');glow.addColorStop(.41,'#80c6ff66');
   glow.addColorStop(.5,'#eaf9ff');glow.addColorStop(.61,'#2a76ff55');glow.addColorStop(1,'#2875ff00');
   pen.fillStyle=glow;pen.fillRect(0,0,w,h);
   for(let j=0;j<h/cell;j++){
     const edge=x+slope*(h/2-(j+.5)*cell);
     const first=Math.max(0,Math.floor(edge/cell)-10);
     for(let i=first;i<Math.min(w/cell,edge/cell+10);i++){
       const [a,b,c]=sparks[(i*31+j*109)%sparks.length];
       const distance=Math.abs((i+.5)*cell-edge);
       const energy=1-ramp(5,64+a*146,distance);
       if(energy<.012)continue;
       pen.globalAlpha=(.50+.46*c)*energy;
       const tone=Math.round(15*energy*(.68+.32*a));
       pen.drawImage(atlas,tone*32+1,Math.floor(b*3)*32+1,30,30,i*cell,j*cell,cell+.2,cell+.2);
     }
   }
   pen.globalAlpha=1;
 };
}
const edges=[...document.querySelectorAll('.node,.agent-card,.outro')].map(makeEdge);
const suggestionEdge=makeEdge(document.querySelector('.suggestion'));
function stream(p,w,h,small){
 ctx.clearRect(0,0,w,h);
 const step=small?Math.max(4,Math.round(w/80)):Math.max(6,Math.round(Math.min(w/132,h/77)));
 for(let i=0;i<4;i++){
    edges[i](p<2?(p-1.38-.104*i)/.30:(p-2.135-.052*i)/.348,step);
 }
 suggestionEdge((p-1.108)/.387,16);
 edges[4](p<3?(p-2.496)/.444:(p-3.147)/.698,step);
 edges[5](p<4?(p-3.483)/.495:(p-4.022)/.608,step);
 if(p<=1||p>=4.73)return;
 const chapter=Math.floor(p),phase=p-chapter;
 const build=chapter===1,fold=chapter===2;
 const peak=build?.449:fold?.505:chapter===3?.57:.28;
 const strength=ramp(Math.max(.018,peak-.354),peak-.018,phase)*(1-ramp(peak+.03,peak+.376,phase));
 if(strength<.003)return;
 ctx.save();
 const agentX=small?.5:.685,agentY=small?.415:.43;
 const center=w*(build?.5:fold?lerp(.5,agentX,phase):.5);
 const baseline=h*(build||fold?(small?.43:.39):chapter===3?lerp(agentY,.91,phase):.92);
 ctx.translate(center,baseline);
 for(const [a,b,c,d] of sparks){
    const f=(a+phase*.87)%1;
    const off=(b-.5)*1.1;
    const y=off*h*(.13+.51*Math.abs(f-.5))+Math.sin(f*6.28+c*2+phase*4)*h*.113;
    const size=(1+d*d*4)*(small?.62:1);
    ctx.fillStyle=d>.37?'#2860ff':'#3caeff';
    ctx.globalAlpha=strength*(.09+.69*c)*Math.sin(f*Math.PI);
    ctx.fillRect((f-.5)*1.12*w,y,size,size);
 }
 ctx.restore();
}
// Isometric studies for the four areas of bank ownership.
const studies=[...document.querySelectorAll('.pillars canvas')].map(c=>c.getContext('2d'));
function drawStudies(t){
 studies.forEach((pen,j)=>{
  const s=Math.sin(t*.001+j),theta=-.48+Math.sin(t*.00061+j)*.14;
  pen.clearRect(0,0,420,274);pen.save();pen.translate(210,138+4*s);pen.lineWidth=1.35;
  const project=(x,y,z)=>[(x*Math.cos(theta)-y*Math.sin(theta)),.4*(x*Math.sin(theta)+y*Math.cos(theta))-z];
  function gradient(a,b){const g=pen.createLinearGradient(-90,0,80,65);g.addColorStop(0,a);g.addColorStop(1,b);return g}
  const blue=gradient('#b4ceff','#3764d8'),ice=gradient('#fff','#a8cbff'),dark=gradient('#30498c','#142753');
  function face(coords,fill){
    pen.beginPath();coords.forEach(([x,y],i)=>i?pen.lineTo(x,y):pen.moveTo(x,y));
    pen.closePath();pen.fillStyle=fill;pen.fill();pen.strokeStyle='#1649ac85';pen.stroke();
  }
  function box(x,y,z,r,d,col=blue){
    const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>project(x+a*r,y+b*r,z));
    const bottom=points.map(([u,v])=>[u,v+d]);
    for(const [a,b] of [[2,3],[3,0]])face([points[a],points[b],bottom[b],bottom[a]],a===2?col:dark);
    face(points,ice);
  }
  if(j===0){
   for(let i=2;i>=0;i--){
     const top=(i-1)*(57+s*6)-18;
     pen.beginPath();pen.ellipse(0,top+36,80,27,0,0,Math.PI);pen.lineTo(-80,top);pen.ellipse(0,top,80,27,0,Math.PI,0,true);pen.closePath();
     pen.fillStyle=gradient('#1a3e98','#89bcff');pen.fill();
     pen.beginPath();pen.ellipse(0,top,80,27,0,0,2*Math.PI);pen.fillStyle=ice;pen.fill();pen.strokeStyle='#4469aa';pen.stroke();
     pen.beginPath();pen.arc(-48,top+40,4,0,Math.PI*2);pen.fillStyle=i===1?'#3ebdff':'white';pen.fill();
   }
  }else if(j===1){
    for(let i=0;i<4;i++)box(0,0,-49+(39+s*3)*i,77,18,i===2?dark:blue);
  }else if(j===2){
    const list=Array.from({length:26},(_,i)=>{
      const a=i*2.399+t*.00072,b=(i+.5)/13-1,r=Math.sqrt(1-b*b);
      return [Math.sin(a)*r*92,b*92,Math.cos(a)*r];
    }).sort((a,b)=>a[2]-b[2]);
    for(const [x,y,z] of list){
      for(const [u,v,e] of list)if(e>z&&Math.hypot(x-u,y-v,94*(z-e))<78){pen.beginPath();pen.moveTo(x,y);pen.lineTo(u,v);pen.strokeStyle='#608ee987';pen.stroke()}
      const r=8+z*3;const g=pen.createRadialGradient(x-r*.35,y-r*.36,0,x,y,r);
      g.addColorStop(0,'#fff');g.addColorStop(1,'#1d51b7');pen.fillStyle=g;pen.beginPath();pen.arc(x,y,r,0,2*Math.PI);pen.fill();
    }
  }else{
    for(let z=-1;z<=1;z+=2) for(let y=-1;y<=1;y+=2) for(let x=1;x>=-1;x-=2){
       const r=41+3*s;
       box(x*r,y*r,z*r+31+(z===1&&x===-1&&y===1?14*(1+s):0),34,66,x===1?blue:dark);
    }
  }
  pen.restore();
 });
}
