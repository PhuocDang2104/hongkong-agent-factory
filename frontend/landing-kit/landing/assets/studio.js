// Map the UI to the photographed bezel. This homography is computed once
// per aspect ratio. Camera movement then acts on the entire set as one unit.
function screenProjection(corners){
 const [[a,b],[c,d],[e,f],[g,h]]=corners;
 const x=c-e,y=g-e,q=a-c+e-g,v=d-f,w=h-f,r=b-d+f-h;
 const z=x*w-y*v,u=(q*w-r*y)/z,t=(x*r-v*q)/z;
 return 'matrix3d('+[(c-a+c*u)/1600,(d-b+d*u)/1600,0,u/1600,(g-a+g*t)/980,(h-b+h*t)/980,0,t/980,0,0,1,0,a,b,0,1].join(',')+')';
}
export function createStudio(canvas,drawAppIcon){
 const uiFont=getComputedStyle(canvas).fontFamily;
 const displayBox=canvas.parentElement,set=displayBox.parentElement,c=canvas.getContext('2d',{alpha:false});
 const suggestion=displayBox.querySelector('.suggestion');
 const tags=Array.from(set.querySelectorAll('.insight'));
 const wide=screenProjection([[747.5,110.5],[1548.5,117.5],[1529,615.3],[733,571.4]]);
 const tall=screenProjection([[145,454],[910,455],[907,911],[146,890]]);
 function logo(c,x,y,r,color){
   c.save();c.translate(x,y);c.strokeStyle=c.fillStyle=color;c.lineWidth=r*.124;
   for(const a of [-.78,.78]){c.beginPath();c.ellipse(0,0,r,r*.37,a,0,Math.PI*2);c.stroke()}
   c.beginPath();c.arc(0,0,r*.17,0,Math.PI*2);c.fill();c.restore();
 }

 // Paint the workspace once per locale, then move it with the bezel.
 function rect(x,y,w,h,r,fill,stroke){
   c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
   if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke()}
 }
 function path(d,color,width=0){
   const line=new Path2D(d);
   if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke(line)}
   else{c.fillStyle=color;c.fill(line)}
 }
 function gradient(x,y,x2,y2,colors){
   const g=c.createLinearGradient(x,y,x2,y2);
   colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));
   return g;
 }
 function label(text,x,y,size,color='#1b2330',weight=400,align='left',spacing=-.5){
   c.font=weight+' '+size+'px '+uiFont;
   c.fillStyle=color;c.textAlign=align;c.letterSpacing=spacing+'px';c.fillText(text,x,y);
   c.letterSpacing='0px';
   return c.measureText(text).width;
 }
 function desktop(vi){
   rect(0,0,1600,980,0,gradient(120,0,1340,950,['#243b84','#669bec','#a1daff','#346cca']));
   path('M0 590C374 400 674 603 1097 150Q1234 -8 1600 -31V980H0Z',gradient(1000,0,1140,980,['#c5e5ff','#6dabed','#336ad8','#173887']));
   path('M-20 1020C294 674 1180 1090 1650 99V1020Z',gradient(250,980,1600,460,['#769aed','#ceeaff','#1356c6']));
   path('M580 988C880 967 1430 873 1620 468V980Z',gradient(920,730,1450,1120,['#e2ecff','#416dd9','#303b85']));
   // Translucent system menu and status indicators.
   rect(0,0,1600,43,0,'#e9f2ffad');
   const ink='#101c30';
   path('M41 16Q45 12 51 15C46 19 46 25 52 27Q48 36 43 33Q40 31 37 33C28 37 20 10 35 14Q39 16 41 16M40 13Q40 6 47 6Q47 12 40 13',ink);
   let x=80;
   for(const text of vi?['ATOMS','Tệp','Sửa','Xem','Cửa sổ','Trợ giúp']:['ATOMS','File','Edit','View','Window','Help']){
      x+=label(text,x,29,22,ink,text==='ATOMS'?700:500)+30;
   }
   rect(1224,13,34,17,4,'transparent',ink);rect(1227,16,21,11,2,ink);rect(1261,18,3,7,1.5,ink);
   path('M1290 17Q1302 6 1315 17 M1295 22Q1302 15 1310 22 M1300 27Q1302 25 1305 27',ink,3.8);
   c.strokeStyle=ink;c.lineWidth=3;c.beginPath();c.arc(1353,19,8.5,0,Math.PI*2);c.stroke();
   path('M1360 26L1366 32',ink,3.4);
   rect(1394,10,25,10,5,ink);rect(1394,23,25,10,5,ink);
   rect(1397,12,6,6,3,'#e5f5ff');rect(1410,25,6,6,3,'#e5f5ff');
   label(vi?'Th 2   8:54':'Mon   8:54 AM',1570,29,21,ink,500,'right');
   c.save();c.shadowColor='#10254d85';c.shadowBlur=36;c.shadowOffsetY=14;
   rect(55,76,1490,762,31,gradient(0,76,120,838,['#f7faff','#ebf1fa','#f8f9fd']),'#ffffffba');
   c.restore();
   const glow=c.createRadialGradient(795,461,20,795,461,667);
   glow.addColorStop(0,'#c4dbffcd');glow.addColorStop(.55,'#d8e9ff84');glow.addColorStop(1,'#fff0');
   rect(56,77,1488,760,30,glow);
   ['#ff6359','#ffbd3c','#2ac74d'].forEach((col,i)=>rect(93+34*i,114,21,21,11,col,'#2e101014'));
   rect(219,109,39,31,6,'transparent','#56647b');
   path('M232 110V138','#56647b',2.4);
   const drop=314+label(vi?'Không gian làm việc':'Workspace',292,135,30,'#303949',600);
   path('M'+drop+' 123l8 8 8-8','#586478',3);
   path('M1223 122v-5a9 9 0 0 1 18 0v5m-9 8v4','#536780',3);
   rect(1219,122,26,20,5,'transparent','#536780');
   label(vi?'Riêng tư':'Private',1261,135,28,'#425575',500);
   rect(1412,103,2,43,1,'#c7d1de');
   const portrait=document.querySelector('.fallback');
   c.save();c.beginPath();c.arc(1475,124,32,0,2*Math.PI);c.clip();
   if(portrait.naturalWidth)c.drawImage(portrait,340,0,840,840,1443,92,64,64);
   else rect(1443,92,64,64,32,'#b6c9e8');
   c.restore();
 }
 function dock(){
   c.save();c.shadowColor='#24366a44';c.shadowOffsetY=4;c.shadowBlur=14;
   rect(469,868,662,96,25,'#ecf2ff90','#ffffff75');c.restore();
   ['finder','outlook','onedrive','teams','atoms','excel','word','trash'].forEach((key,i)=>{
      const x=487+i*79+(i===7?11:0);
      c.save();c.translate(x,881);
      c.shadowColor='#0923614a';c.shadowOffsetY=3;c.shadowBlur=5;
      rect(0,0,66,66,15,key==='atoms'?'#1e63f3':'#fafcff');
      c.shadowBlur=c.shadowOffsetY=0;
      if(key==='finder'){
        path('M0 15Q0 0 15 0H37Q27 18 26 36H36L39 66H15Q0 66 0 51Z',gradient(0,0,0,66,['#3dd8ff','#1b6bff']));
        path('M15 16v7m34-7v7M12 42Q33 56 55 42','#192353',3.4);
      }else if(key==='atoms'){
        logo(c,33,33,29,'#fff');rect(30,73,6,6,3,'#17274d');
      }else if(key==='trash'){
        rect(-17,0,1.5,66,0,'#03226152');
        path('M17 16H49L46 54H20Z M14 12H52M28 7H38 M28 25V44M37 25V44','#72819a',3.6);
      }else drawAppIcon(c,key,5,5,56);
      c.restore();
   });
 }
 function display(){
   const vi=document.documentElement.lang==='vi';
   c.save();c.lineCap=c.lineJoin='round';
   desktop(vi);dock();
   c.restore();
 }
 let lang='',format='',scale,offsetX,offsetY,focus;
 Promise.allSettled([document.fonts.ready,document.querySelector('.fallback').decode()]).then(()=>{
   lang=document.documentElement.lang;display();
 });
 const ease=(a,b,x)=>{const f=Math.min(1,Math.max(0,(x-a)/(b-a)));return f*f*(3-2*f)};
 return function paint(p,width,height,mx,my,demo){
    const mobile=width<=height;
    if(lang!==document.documentElement.lang){lang=document.documentElement.lang;display()}
    if(format!==width+'x'+height){
       format=width+'x'+height;
       const w=mobile?941:1672,h=mobile?1672:941;
       set.style.width=w+'px';set.style.height=h+'px';
       displayBox.style.transform=mobile?tall:wide;
       // Reserve negative space at the top on wide screens for navigation.
       scale=mobile?width/w:Math.max(width/w,Math.min(height/h,width*1.26/w));
       offsetX=(width-w*scale)*(mobile?.5:.865);
       offsetY=mobile?(height-h*scale)*.37:Math.max(0,(height-h*scale)*.55);
       focus=[offsetX+(mobile?525:1138)*scale,offsetY+(mobile?683:350)*scale];
    }
    const arrive=1-ease(.52,.91,p),push=ease(1.025,1.59,p);
    // Keep the screen and bezel rigid while the camera tracks the pointer.
    // Reserve just enough overscan to avoid exposing the photograph's edges.
    const track=mobile?0:(1-arrive)*(1-push);
    const focusDemo=demo*(1-push);
    const zoom=1+arrive*.49+push*(mobile?3.5:2.18)+track*.026+focusDemo*(mobile?.13:.05);
    const dx=(1-zoom)*focus[0]+offsetX*zoom+width*arrive*(mobile?.16:.285)+(push+focusDemo*(mobile?1:.14))*(width*.5-focus[0])-mx*width*.0067*track;
    const dy=(1-zoom)*focus[1]+offsetY*zoom+height*arrive*.136+push*(height*.5-focus[1])+my*height*.007*track;
    set.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+scale*zoom+')';
    const smear=arrive*4.3+ease(.593,.651,p)*(1-ease(.675,.758,p))*3.1;
    set.style.filter=smear>.15?'blur('+smear+'px)':'none';
    // The suggestion arrives on its own as the camera finds the laptop.
    // Scrub the reveal with the same camera position when scrolling back.
    const show=ease(.735,.936,p),expand=ease(1.055,1.42,p);
    suggestion.style.opacity=show;
    suggestion.style.transform='translate3d(0,'+(94*(1-show))+'px,0) scale('+(1-.08*(1-show)+.11*expand+(mobile?.025:.09)*demo*(1-expand))+')';
    tags.forEach((el,i)=>{
      const appear=ease(.754+.043*i,.909+.041*i,p),leave=ease(1.014+i*.015,1.203,p);
      const k=appear*(1-leave)*(1-demo);
      el.style.opacity=k;
      el.style.transform='perspective(840px) translate3d('+((i===1?-1:1)*105*(1-k)-mx*10)+'px,'+(84*(1-k)+my*8)+'px,'+(-185*(1-k))+'px) rotateY('+((i===1?-30:30)*(1-k)+mx*4)+'deg) rotateZ('+[-7,7,-4][i]+'deg)';
    });
 };
}
