// App emblems and individual examples on the orbiting panes.
const officeTile=(letter,color)=>'<rect x="1" y="8" width="16" height="16" rx="1.8" fill="'+color+'"/><text x="9" y="20" font-family="Arial" font-size="11" font-weight="700" text-anchor="middle" fill="white">'+letter+'</text>';
const icons={
 source:'<path d="M2 8q0-3 3-3h8l3 4h11q3 0 3 3v13q0 2-3 2H5q-3 0-3-3Z" fill="#1856dd"/><path fill="#4e93ff" d="M2 12h28v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3Z"/><path fill="none" stroke="#fff" stroke-width="2" d="M8 18h12M8 22h8"/>',
 task:'<path fill="#7556ef" d="M19 2 4 18h10l-2 12 16-18H17Z"/><path fill="#a07fff" d="M19 2 4 18h10Z"/>',
 gmail:'<path d="M3 8v18h5V12m21-4v18h-5V12" fill="#4285f4"/><path d="M29 8v18h-5V12" fill="#34a853"/><path fill="#ea4335" d="M3 7q0-3 4-1l9 7L25 6q4-2 4 1v5L16 22 3 12z"/><path fill="#fbbc04" d="M24 7l2-1q3-2 3 2v4l-5 4z"/><path fill="#c5221f" d="M8 7 6 6Q3 4 3 8v4l5 4z"/>',
 drive:'<path d="M11 3h10l10 18H21z" fill="#fbbc04"/><path d="M1 21 11 3l5 9-10 17z" fill="#00ac47"/><path d="M1 21h30l-5 8H6z" fill="#4285f4"/><path d="M11 3h10l-5 9z" fill="#188038"/><path d="M1 21h10l-5 8z" fill="#0066da"/><path d="M21 21h10l-5 8z" fill="#ea4335"/>',
 calendar:'<path fill="#4285f4" d="M3 3h26v20H3z"/><path fill="#34a853" d="M3 23h20v6H3z"/><path fill="#fbbc05" d="M23 3h6v20h-6z"/><path fill="#ea4335" d="M23 23h6l-6 6z"/><path fill="#fff" d="M9 9h14v14H9z"/><text x="16" y="20" font-size="11" font-weight="600" fill="#4285f4" font-family="Arial" text-anchor="middle">31</text>',
 sheets:'<path fill="#0f9d58" d="M6 2h13l7 7v21H6z"/><path fill="#87d2a5" d="M19 2v7h7z"/><path fill="none" stroke="#fff" stroke-width="1.4" d="M10 13h12v11H10zM10 17h12m-12 3.5h12m-7-7v10"/>',
 docs:'<path fill="#4487f7" d="M6 2h13l7 7v21H6z"/><path fill="#bdd3ff" d="M19 2v7h7z"/><path fill="none" stroke="#fff" stroke-width="1.5" d="M10 14h12m-12 4h12m-12 4h8"/>',
 pdf:'<rect x="3" y="3" width="26" height="26" rx="5" fill="#ed393b"/><path d="M16 9c2 2-3 12-5 13-6 2 8-8 12-3 2 3-5 1-7-6-2-6 0-6 0-4Z" fill="none" stroke="white" stroke-width="1.3"/>',
 teams:'<path fill="#5059c9" d="M31 9a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0M21 14h10v7a5 5 0 0 1-10 0Z"/><path fill="#7b83eb" d="M22 6.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M10 13h15v9a7.5 7.5 0 0 1-15 0Z"/>'+officeTile('T','#464eb8'),
 outlook:'<rect x="9" y="3" width="20" height="24" rx="2" fill="#0364b8"/><path fill="#41a5ee" d="M9 8h20v11H9z"/><path fill="#0078d4" d="M16 8h7v6h-7zm7 6h6v6h-6z"/><path fill="#0a438a" d="m8 14 12 6 11-6v13H8Z"/><path fill="#1490df" d="m8 14 22 13H8Z"/><path fill="#28b0f3" d="M31 14v12q0 2-2 2H8Z"/>'+officeTile('O','#0755a5'),
 word:'<rect x="9" y="3" width="21" height="26" rx="2" fill="#103f91"/><path fill="#41a5ee" d="M9 10V5q0-2 2-2h17q2 0 2 2v5Z"/><path fill="#2b7cd3" d="M9 10h21v6H9Z"/><path fill="#185abd" d="M9 16h21v7H9Z"/>'+officeTile('W','#164da7'),
 excel:'<rect x="9" y="3" width="21" height="26" rx="2" fill="#185c37"/><path fill="#21a366" d="M9 5q0-2 2-2h17q2 0 2 2v11H9Z"/><path fill="#33c481" d="M20 3h8q2 0 2 2v5H20Z"/><path fill="#107c41" d="M9 10h11v6h10v7H9Z"/>'+officeTile('X','#0e6537'),
 powerpoint:'<path fill="#d35230" d="M31 16a13 13 0 1 1-26 0 13 13 0 1 1 26 0"/><path fill="#ff8f6b" d="M5 16A13 13 0 0 1 18 3v13Z"/><path fill="#ed6c47" d="M18 3a13 13 0 0 1 13 13H18Z"/>'+officeTile('P','#b7472a'),
 onedrive:'<path fill="#0364b8" d="M5 16a10 10 0 0 1 19.8-2L16 20Z"/><path fill="#0078d4" d="M4 25A8 8 0 1 1 14 12l14 10-4 4H9Z"/><path fill="#28a8ea" d="M5 25 22 14a6.6 6.6 0 1 1 3 12H9Z"/><path fill="#1490df" d="m5 25 11-7 12 7q-1 1-4 1H9q-3 0-4-1Z"/>'
};

// Canvas text is cached. Start loading both languages before the first draw.
const cardFont=getComputedStyle(document.body).fontFamily;
document.fonts.load('400 16px '+cardFont,'ATOMS Tiếng Việt Đ').catch(()=>{/* Use the CSS fallback. */});

// Share the same vector app marks with the animated textures and laptop UI.
const symbolCache=new Map();
function drawAppIcon(ctx,key,x,y,size){
   if(!symbolCache.has(key)){
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.innerHTML=icons[key];symbolCache.set(key,svg);
   }
   function draw(el){
     ctx.save();
     const number=k=>Number(el.getAttribute(k));
     if(el.hasAttribute('fill'))ctx.fillStyle=el.getAttribute('fill');
     if(el.tagName==='g'){
       const m=el.transform.baseVal.consolidate().matrix;
       ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);
       for(const child of el.children)draw(child);
     }else if(el.tagName==='text'){
       ctx.textAlign='center';ctx.font='600 11px '+cardFont;
       ctx.fillText(el.textContent,number('x'),number('y'));
     }else{
       const path=new Path2D(el.getAttribute('d')||'');
       if(el.tagName==='rect')path.roundRect(number('x'),number('y'),number('width'),number('height'),number('rx'));
       if(el.getAttribute('fill')!=='none')ctx.fill(path);
       if(el.hasAttribute('stroke')){
         ctx.strokeStyle=el.getAttribute('stroke');ctx.lineWidth=number('stroke-width');ctx.stroke(path);
       }
     }
     ctx.restore();
   }
   ctx.save();ctx.translate(x,y);ctx.scale(size/32,size/32);
   for(const el of symbolCache.get(key).children)draw(el);
   ctx.restore();
}

function icon(key){
 return '<span class="app-icon '+key+'" aria-hidden="true">'+(key==='mark'?'<img src="/landing/assets/mark.svg" alt="">':'<svg viewBox="0 0 32 32">'+icons[key]+'</svg>')+'</span>';
}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const orbit=document.querySelector('#orbit');
// Two slightly tilted circular paths. Each app completes a real revolution.
// Z controls perspective, foreshortening and which side of the subject is visible.
const rings=[
 [
   ['teams','Teams','Team chat','3 new replies'],
   ['drive','Google Drive','Shared files','Recent activity'],
   ['powerpoint','PowerPoint','Sales deck','12 slides'],
   ['calendar','Calendar','Recurring tasks','Every weekday'],
   ['word','Word','Project brief','2 edits pending'],
   ['gmail','Gmail','Team inbox','Draft ready']
 ],
 [
   ['sheets','Google Sheets','Task status','In progress'],
   ['outlook','Outlook','Follow-up','Send at 9 AM'],
   ['docs','Google Docs','Work notes','Summary ready'],
   ['onedrive','OneDrive','Project files','Just synced'],
   ['pdf','PDF','Documents','Ready for review'],
   ['excel','Excel','Monthly budget','Totals updated']
 ]
];
const cards=rings.flatMap((ring,band)=>ring.map(([key,name,title,detail],i)=>{
 const card=document.createElement('div');card.className='holo';
 const meter=key==='sheets'?'<div class="meter"><i></i></div>':'';
 card.innerHTML='<div class="holo-top">'+icon(key)+name+'<b>•••</b></div><div class="item-title">'+title+'</div><div class="detail">'+detail+'</div>'+meter;
 orbit.append(card);
 return {card,key,name,angle:i*Math.PI*2/ring.length+(band?.37:-.096),band};
}));

// Only redraw the text and small activity traces on a language change.
// The moving glass, highlights and depth of field are shaded on the GPU.
function drawPanel(texture,{card,key,name,angle}){
 const c=texture.getContext('2d');
 c.clearRect(0,0,512,336);
 const tone={
   gmail:'#e05846',drive:'#1465f6',calendar:'#316ffa',pdf:'#e45949',sheets:'#089c75',docs:'#2676ec',
   teams:'#5b5fc7',outlook:'#0078d4',word:'#185abd',excel:'#107c41',powerpoint:'#d35230',onedrive:'#1490df'
 }[key];
 c.fillStyle='#ffffff';c.beginPath();c.roundRect(27,26,66,66,18);c.fill();
 drawAppIcon(c,key,33,32,54);
 c.font='500 28px '+cardFont;c.fillStyle='#384863';c.fillText(name,109,69);
 c.fillStyle='#697a96';
 for(let i=0;i<3;i++){c.beginPath();c.arc(451+14*i,56,4.3,0,Math.PI*2);c.fill()}
 c.letterSpacing='-1.55px';c.fillStyle='#0b172e';c.font='500 45px '+cardFont;
 c.fillText(card.querySelector('.item-title').textContent,27,156,460);
 c.letterSpacing='-.35px';c.fillStyle='#354966';c.font='400 32px '+cardFont;
 c.fillText(card.querySelector('.detail').textContent,29,201,454);c.letterSpacing='0px';
 if(key==='calendar'){
    const days=document.documentElement.lang==='vi'?['T2','T3','T4','T5','T6','T7','CN']:['M','T','W','T','F','S','S'];
    c.font='600 24px '+cardFont;c.textAlign='center';
    days.forEach((d,i)=>{
      const x=55+i*66;
      c.fillStyle=i<5?tone+'24':'#7086a911';c.beginPath();c.arc(x,265,26,0,Math.PI*2);c.fill();
      c.fillStyle=i<5?tone:'#727982';c.fillText(d,x,273);
    });
    c.textAlign='left';
 }else if(key==='excel'){
    [32,48,26,45,59,40,54,73,48,68,58,80].forEach((h,i)=>{
      c.fillStyle=i===11?tone:tone+'99';
      c.beginPath();c.roundRect(30+i*38,304-h,26,h,5);c.fill();
    });
 }else if(key==='powerpoint'){
    for(let i=0;i<6;i++){
      const x=30+i*77;
      c.fillStyle=i===0?tone:tone+'26';
      c.beginPath();c.roundRect(x,242,68,48,5);c.fill();
      c.fillStyle=i===0?'white':tone;
      c.fillRect(x+10,254,27,5);c.fillRect(x+10,266,46,3);c.fillRect(x+10,274,38,3);
    }
 }else if(key==='word'){
    [320,435,238].forEach((w,i)=>{
      c.fillStyle=i===1?tone:tone+'55';
      c.beginPath();c.roundRect(30,232+i*25,w,10,5);c.fill();
    });
 }else if(key==='sheets'||key==='onedrive'){
    for(let i=0;i<24;i++){
      c.fillStyle=key==='onedrive'||i<18?tone:'#7f8ca52c';c.beginPath();
      c.roundRect(30+i*19,247,13,46,5);c.fill();
    }
 }else if(key==='pdf'){
    c.lineCap='round';c.strokeStyle=tone;c.lineWidth=4.7;
    c.stroke(new Path2D('M35 290C80 284 148 210 126 228S64 309 121 275Q174 228 145 279T197 256Q176 301 224 266T245 272Q242 285 299 261M112 297L335 281'));
    c.strokeStyle='#71829977';c.lineWidth=3;c.setLineDash([7,8]);
    c.beginPath();c.moveTo(30,303);c.lineTo(481,303);c.stroke();c.setLineDash([]);
 }else{
    const wash=c.createLinearGradient(0,225,0,337);
    wash.addColorStop(0,tone+'56');wash.addColorStop(1,tone+'03');
    c.beginPath();
    for(let i=0;i<=84;i++){
      const x=i/84;
      const y=300-x*59+Math.sin(x*17+angle)*12+Math.cos(i*1.25+angle)*6+Math.sin(i*4.83)*6;
      c.lineTo(512*x,y);
    }
    c.lineWidth=4.3;c.lineJoin='round';c.strokeStyle=tone;c.stroke();
    c.lineTo(512,338);c.lineTo(0,338);c.closePath();c.fillStyle=wash;c.fill();
 }
}

// Use a shared 3D pose for the WebGL surfaces and the CSS fallback.
function moveCards(t,px,py,enter,p,small,cx,webgl,approach){
 const pan=ramp(.415,.754,p);
 const gather=ramp(.03,.83,approach);
 const focus=1-.78*ramp(.208,.432,p)*(1-ramp(.451,.556,p));
 const roll=.182+py*.037+pan*.21;
 // Let the upper ring fade behind the wider two-line heading on tablets.
 const inset=.12*(1-ramp(1.18,1.57,width/height));
 for(const item of cards){
   const {card,angle,band}=item;
   const a=angle+t*(band?.000189:.000219)+px*.09+(enter-1)*.42+gather*.79+p*.72-pan*.9;
   const z=Math.cos(a),s=Math.sin(a),depth=z*(band?.252:.235);
   const perspective=1/(1-depth/1.18);
   const radius=band?.293:.281;
   const x=.508+s*radius*perspective+px*z*.014+pan*(.255-.335*z);
   const y=(band?.574:.356)+(x-.508)*.278+z*.061+py*z*.014+pan*(band?.134:-.063);
   const front=ramp(-.28,.64,z);
   const size=(1-gather*.44)*(small?.165:.158)*(band?.94:1)*(.89+.11*enter)*(1+pan*(.38+.26*z));
   const gutter=band?0:inset;
   const safe=small?1:ramp(.244+gutter,.337+gutter,cx+(x-.5)*pictureWidth/width);
   const opacity=enter*(1-gather)*(.72+.28*front)*safe*focus*(1-ramp(.493,.665,p));
   const tilt=roll+.046*Math.sin(2*a+band);
   const pitch=.122+py*.045+Math.cos(a+.35)*.044;
   Object.assign(item,{x,y,depth,size,tilt,pitch,yaw:a,opacity,front});
   if(webgl)continue;
   const face=ramp(.25,.385,x)*(1-ramp(.535,.69,x))*front;
   card.style.opacity=opacity*(1-face*(band?.36:.55));
   card.style.zIndex=String(z>=0?21+Math.round(z*8):11+Math.round(z*8));
   const yaw=Math.atan2(s*Math.sign(z),Math.abs(z));
   card.style.transform='translate3d('+x*100+'cqw,'+y*100*2/3+'cqw,0) translate(-50%,-50%) perspective(118cqw) rotateZ('+tilt+'rad) rotateX('+pitch+'rad) rotateY('+yaw+'rad) scale('+size*perspective/.207+')';
 }
}
