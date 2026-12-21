// A single clock drives the closing shot, including motion on the way back up.
function createFinale(section,motion){
 const get=selector=>section.querySelector(selector);
 const reel=get('.vista-reel'),windows=get('.vista-windows'),pause=get('.vista-pause');
 const ornament=get('.vista-sun canvas'),grass=get('.vista-grass');
 const lines=[...section.querySelectorAll('#vista-title span, .vista-copy .try')];
 const dock=document.querySelector('.agent-banner .bot');
 const ball=document.querySelector('.rail');
 const footer=document.querySelector('.horizon-footer');
 const steps=[
   {
     title:['Bob the Agent','Bob the Agent'],sub:['Your morning brief is ready.','Bản tin sáng đã sẵn sàng.'],
     rows:[['gmail','Inbox sorted','Đã lọc email'],['calendar','Calendar checked','Đã xem lịch'],['docs','Brief drafted','Đã soạn bản tin']]
   },
   {
     title:['Daily workflow','Workflow hằng ngày'],sub:['Scheduled for every morning.','Chạy tự động mỗi sáng.'],
     rows:[['calendar','Start workflow','Bắt đầu','08:00'],['drive','Review new files','Xem tài liệu mới','08:01'],['sheets','Update tracker','Cập nhật tiến độ','08:02']]
   },
   {
     title:['Ready for review','Chờ bạn duyệt'],sub:['You decide what gets sent.','Bạn quyết định nội dung gửi đi.'],
     rows:[['docs','Meeting notes','Ghi chú cuộc họp'],['sheets','Weekly report','Báo cáo tuần'],['gmail','Follow-up email','Email nhắc việc']]
   }
 ];
 const panes=steps.map((item,i)=>{
   const pane=document.createElement('button');
   pane.className='desk-pane';pane.type='button';
   pane.innerHTML='<span class="desk-chrome" aria-hidden="true"><i></i><img src="/landing/assets/mark.svg" alt="">ATOMS</span>'+
    '<span class="desk-cover"><span class="desk-art" aria-hidden="true"></span><strong></strong><small></small></span>'+
    '<span class="desk-items">'+item.rows.map(([symbol,,,time])=>
      '<span class="desk-row"><svg viewBox="0 0 32 32" aria-hidden="true">'+icons[symbol]+'</svg><span></span>'+
      (time?'<small>'+time+'</small>':'<i class="desk-check"><svg aria-hidden="true"><use href="#check"/></svg></i>')+'</span>'
    ).join('')+'</span><span class="desk-pages" aria-hidden="true">'+steps.map((_,j)=>'<i class="'+(i===j?'here':'')+'"></i>').join('')+'</span>';
   const art=pane.querySelector('.desk-art');
   if(!i)art.append(dock.cloneNode(true));
   else if(i===1)art.innerHTML='<svg viewBox="0 0 32 32">'+icons.calendar+'</svg>';
   else art.innerHTML='<svg viewBox="0 0 48 48"><rect x="2" y="2" width="44" height="44" rx="13" fill="url(#signal-blue)"/><path d="m14 24 6 6 14-14" fill="none" stroke="white" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
   pane.addEventListener('click',()=>advance(true));
   windows.append(pane);return pane;
 });

 // Time each glide from the start of the last one, independently of frame rate.
 const cycleMs=4500;
 let current=0,chapter=0,moving=false,nextPreview=0,lang=0,paused=false;
 const reelObserver=new IntersectionObserver(([entry])=>{
   nextPreview=entry.intersectionRatio>=.35?performance.now()+cycleMs:0;
 },{threshold:.35});
 reelObserver.observe(reel);
 let inView=false,compact=false,started=-1,ready=false,last=-1,approach=1;
 let relayout=true,oldFrame=-1,oldOffset=-1,oldPose=-1,top=0,bottom=0,height=0,lastY=-1;
 const txt=(en,vi)=>lang?vi:en;
 function syncPause(){
   pause.setAttribute('aria-pressed',String(paused));
   pause.ariaLabel=paused?txt('Resume previews','Phát tiếp'):txt('Pause previews','Tạm dừng');
 }
 function language(vietnamese){
   lang=Number(vietnamese);
   lines[0].textContent=txt('Let ATOMS handle','Để ATOMS lo');
   lines[1].textContent=txt('the routine.','những việc lặp lại.');
   lines[2].querySelector('span').textContent=txt('Build your first agent','Tạo AI agent đầu tiên');
   reel.ariaLabel=txt('ATOMS preview','Xem thử ATOMS');
   panes.forEach((pane,i)=>{
     const step=steps[i];
     pane.querySelector('strong').textContent=step.title[lang];
     pane.querySelector('.desk-cover small').textContent=step.sub[lang];
     pane.querySelectorAll('.desk-row > span').forEach((label,j)=>label.textContent=step.rows[j][lang+1]);
     pane.ariaLabel=step.title[lang]+'. '+step.sub[lang]+' '+txt('Next preview','Xem tiếp');
   });
   syncPause();relayout=true;
 }
 function markCurrent(){
   panes.forEach((pane,i)=>{
     pane.inert=i!==current;
     pane.setAttribute('aria-hidden',String(i!==current));
     pane.toggleAttribute('data-current',i===current);
   });
 }
 function advance(manual){
   if(moving)return;
   restartClock();
   const keyboard=manual&&panes[current].matches(':focus-visible');
   const finish=()=>{
     current=(current+1)%panes.length;chapter=current;moving=false;
     markCurrent();positionReel();
     if(keyboard)panes[current].focus({preventScroll:true});
   };
   if(motion.matches){finish();return}
   moving=true;
   const frame={value:0};
   gsap.to(frame,{value:1,duration:compact?.68:1.12,ease:'power3.inOut',
     onUpdate(){chapter=current+frame.value;positionReel()},onComplete:finish});
 }
 function positionReel(){
   panes.forEach((pane,i)=>{
     let d=i-chapter;
     if(d>1.5)d-=3;if(d< -1.5)d+=3;
     const distance=Math.abs(d);
     const blur=ramp(.08,.95,distance);
     const alpha=compact?1-ramp(.11,.82,distance):1-.39*blur-.61*ramp(1.15,1.48,distance);
     pane.style.visibility=alpha<.002?'hidden':'visible';
     if(alpha<.002)return;
     pane.style.opacity=alpha;
     pane.style.zIndex=String(2-Math.round(distance));
     pane.style.filter=blur>.001?'blur('+blur*(compact?4:8)+'px)':'none';
     const offset=compact?d*102+'%':'calc('+d*47+'% + '+d*41+'dvh)';
     pane.style.transform='translate3d(0,'+offset+',0) scale('+(1-.065*blur)+')';
   });
   pause.style.opacity=moving?1-ramp(0,.22,Math.abs(chapter-current)) :1;
 }
 markCurrent();
 function restartClock(){if(nextPreview)nextPreview=performance.now()+cycleMs}
 pause.addEventListener('click',()=>{paused=!paused;restartClock();syncPause()});
 document.addEventListener('visibilitychange',restartClock);
 motion.addEventListener('change',restartClock);
 windows.addEventListener('focusout',restartClock);

 // Sample the same two orbits as the ATOMS mark on a coarse grid. The
 // stepped fringe and the diffused light are separate from the mountain mask.
 const lattice=[];
 const N=58;
 for(let row=0;row<N;row++)for(let col=0;col<N;col++){
   const x=(col+.5)/N-.5,y=(row+.5)/N-.5;
   const a=(x+y)*Math.SQRT1_2,b=(x-y)*Math.SQRT1_2;
   const orbit=(u,v)=>{
     const t=Math.atan2(v/.197,u/.541);
     return Math.hypot(u-.541*Math.cos(t),v-.197*Math.sin(t));
   };
   const edge=Math.min(orbit(a,b)-.046,orbit(b,a)-.046,Math.hypot(x,y)-.085);
   if(edge>.022)continue;
   const random=(Math.sin(col*12.423+row*76.02)*54265.26)%1;
   lattice.push({col,row,edge,x,y,seed:Math.abs(random),gate:.11+.26*(.5+y)+.42*Math.abs(random)});
 }
 function lightUp(amount){
   const ctx=ornament.getContext('2d'),W=ornament.width,s=W/N;
   ctx.clearRect(0,0,W,W);
   for(const c of lattice){
     const reveal=ramp(c.gate,c.gate+.21,amount);
     if(!reveal)continue;
     const u=c.col*s,v=c.row*s;
     ctx.globalAlpha=reveal*(c.edge<0?1:.35*ramp(.022,0,c.edge));
     if(c.edge<0){
       ctx.fillStyle=reveal<.63?'#579cff':c.x<0?'#a6dfff':'#ffedd9';
       ctx.fillRect(u-2,v-1,s+4,s+2);
     }
   }
   for(const c of lattice){
     const reveal=ramp(c.gate,c.gate+.21,amount);
     if(!reveal||c.edge>=0)continue;
     const u=c.col*s,v=c.row*s;
     ctx.globalAlpha=reveal;
     ctx.fillStyle=reveal<.55?'#97caff':reveal<.82?'#d3efff':'#fff';
     ctx.fillRect(u-.45,v-.4,s+1,s+1);
     ctx.fillStyle='rgba(40,111,173,'+(.13+.28*c.seed)+')';
     ctx.fillRect(u+.44*s,v+.46*s,.13*s,.11*s);
   }
   ctx.globalAlpha=1;
 }
 // Procedural, shallow-focus seed heads in front of the lens.
 function tuftLayer(w,h){
   const ctx=grass.getContext('2d');
   grass.width=Math.min(w*1.1,1850);grass.height=Math.ceil(.49*h*grass.width/(1.1*w));
   const W=grass.width,H=grass.height;
   let state=298;
   const rand=()=>{state=state*16807%2147483647;return state/2147483647};
   for(let n=0;n<49;n++){
     const left=n<39;
     const x=left?rand()*.235*W:W*(.85+.17*rand()),L=H*(left?.08+rand()*.35:.04+rand()*.13);
     const top=H-L;
     ctx.beginPath();ctx.moveTo(x,H);ctx.quadraticCurveTo(x+L*.052,top+L*.3,x-L*.12,top);
     ctx.strokeStyle='rgba(106,82,48,.51)';ctx.lineWidth=2;ctx.stroke();
   }
   for(const [u,y,len,angle,opacity] of [[.105,.48,.33,-.98,.89],[.124,.60,.22,-.46,.58],[.185,.73,.34,-.96,.95],[.057,.67,.19,-.65,.4],[.2,.93,.27,-.81,.37],[.94,.8,.2,.61,.47]]){
     ctx.save();ctx.translate(u*W,y*H);ctx.rotate(angle);ctx.globalAlpha=opacity;
     ctx.scale(len*H,len*H);
     ctx.fillStyle='#b89263';ctx.fillRect(-.012,0,.024,3);
     // Loose, overlapping clusters catch light on their upper edges.
     for(let i=0;i<19;i++){
       const t=rand(),r=(rand()-.5)*.55*Math.sin(Math.PI*t)**.62;
       const light=r+.32*rand();
       ctx.fillStyle=light<0?'#795739':light<.17?'#ba8d67':light<.32?'#ecc9a1':'#ffe2bf';
       for(let j=0;j<15;j++){
         const dx=(rand()-.5)*.19;
         ctx.beginPath();ctx.ellipse(r+dx,t-.5+(rand()-.5)*.21,.009+.017*rand(),.05+.08*rand(),.64+dx*2,0,Math.PI*2);ctx.fill();
       }
     }
     ctx.restore();
   }
 }
 const set=(key,value)=>section.style.setProperty(key,value.toFixed(4));
 function measure(){
   // Keep the end frame flush with the viewport when the translated
   // content above changes height or a webfont finishes loading.
   const pinned=inView&&Math.abs(lastY-top)<2;
   const atBottom=inView&&Math.abs(lastY-bottom)<2;
   const oldTop=top,oldBottom=bottom;
   height=section.offsetHeight;top=section.getBoundingClientRect().top+scrollY;
   bottom=top+height+footer.offsetHeight-innerHeight;
   if(scrollY>0){
     if(atBottom&&oldBottom!==bottom)window.scrollTo(0,bottom);
     else if(pinned&&oldTop!==top)window.scrollTo(0,top);
   }
   compact=matchMedia('(max-aspect-ratio:1/1)').matches;
   positionReel();relayout=false;
 }
 function layout(){relayout=true;ready=false}
 const sizeObserver=new ResizeObserver(layout);
 sizeObserver.observe(document.querySelector('.bank'));sizeObserver.observe(section);sizeObserver.observe(footer);
 const faqObserver=new ResizeObserver(()=>{relayout=true});
 faqObserver.observe(document.querySelector('.faq'));
 function open(credits=false){
   section.querySelectorAll('img').forEach(el=>el.loading='eager');
   measure();
   const target=()=>credits?bottom:top;
   window.scrollTo(0,target());
   const align=()=>{
     if(location.hash===(credits?'#footer':'#finale')&&Math.abs(scrollY-target())<120){
       measure();window.scrollTo(0,target());
     }
   };
   document.fonts.ready.then(align);
   if(credits)started=performance.now()-2000;
   else if(!inView)started=-1;
 }
 function paint(now,x,y,force){
   if(relayout||force)measure();
   // Prepare the foreground while it's still offscreen, before the reveal.
   if(!ready&&!motion.matches&&scrollY+2*innerHeight>=top){
     tuftLayer(innerWidth,height);
     ready=true;
   }
   const seen=clamp((scrollY+innerHeight-top)/height);
   if(seen===0&&!inView)return false;
   if(seen===0){
     inView=false;started=-1;last=-1;oldFrame=-1;oldPose=-1;
     document.body.classList.remove('in-vista','in-credits');ball.inert=false;
     return false;
   }
   if(started===-1)started=now;
   inView=true;
   const below=clamp((scrollY-top)/height);
   if(lastY!==scrollY||force||last<0){
     lastY=scrollY;
     set('--descent',below);
     document.body.classList.toggle('in-vista',seen>.93);
     document.body.classList.toggle('in-credits',below>.12);
     reel.inert=below>.73;
     ball.inert=seen>.93;
   }
   const still=motion.matches;
   const entry=still?1:Math.min(ramp(.025,.965,seen),ramp(0,1830,now-started));
   if(entry!==last||force){
     approach=1-entry;
     set('--approach',approach);set('--sun',ramp(.06,.68,entry));
     const frame=Math.round(46*ramp(.025,.84,entry));
     if(frame!==oldFrame){lightUp(frame/46);oldFrame=frame}
     lines.forEach((line,i)=>line.style.setProperty('--line',ramp(.23+i*.075,.78+i*.085,entry)));
     const appear=ramp(.20,.93,entry);
     reel.style.opacity=appear;reel.style.transform='translateY('+(1-appear)*34+'%)';
     last=entry;
   }
   const px=still?0:x+.14*Math.sin(now*.00026),py=still?0:y+.16*Math.sin(now*.00032);
   const offset=px.toFixed(3)+'/'+py.toFixed(3);
   if(offset!==oldOffset){
     oldOffset=offset;set('--pan',px);set('--tilt',py);
   }
   const pose=still?0:Math.floor(now/42);
   if(pose!==oldPose||force||entry<1){
     oldPose=pose;
     const drift=still?0:Math.sin(now*.00078)*.45+Math.sin(now*.00145)*.12;
     grass.style.transform='translate3d('+(px*1.72+drift)+'%,'+(py*1.5+approach*12)+'%,0) skewX('+drift*3+'deg)';
   }
   if(nextPreview&&now>=nextPreview&&!still&&!paused&&!document.hidden&&!panes[current].matches(':focus-visible'))advance(false);
   return seen>.999;
 }
 return {paint,language,layout,open};
}
