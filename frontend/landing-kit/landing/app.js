const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const clamp=x=>Math.max(0,Math.min(1,x));
function ramp(a,b,v){const p=clamp((v-a)/(b-a));return p*p*(3-2*p)}
const lerp=(a,b,f)=>a+(b-a)*f;
const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const finale=createFinale($('#finale'),motion);
const mobile=window.matchMedia('(max-aspect-ratio: 4/5), (max-width: 660px) and (orientation: portrait)');
const track=$('.scroll-track'),panels=all('.panel'),steps=$('.steps'),nav=$('#directory'),toggle=$('#menu-toggle');
const photo=$('#photo'),actor=$('.actor'),studio=$('#studio'),rail=$('.rail'),bank=$('.bank'),stage=$('.stage');
const nodes=all('.flow > *'),anchors=all('nav [data-go]'),outro=$('.outro');
const theater=$('.theater'),context=$('.context');
const connections=$('.connections');
const contextRows=all('.connect-copy > h2,.connect-copy > .lead,.signals li,.connections .privacy,.connect-details > .next');
// Suggestion, prompt and Skill Recorder are three ways to start Step 01.
const demonstration=1.75;
const chapters=[0,.5,1,1.5,demonstration,2,3,4,5];
const offerView=$('.offer-view'),promptView=$('.prompt-view'),promptField=$('#task-prompt');
const previewTask=$('.composer-foot button'),promptCaption=$('.prompt-caption');
const demoView=$('#demo-view'),demoCaption=$('.demo-caption');
const wipePrompt=createPromptWipe($('#prompt-sweep'),[offerView,promptView,demoView]);
const promptCheck=$('.prompt-check'),promptEditor=$('.prompt-editor'),requestBubble=$('.request-bubble');
let taskText='';
let width,height,dpr,active=-1,px=0,py=0,pointerX=0,pointerY=0,slide=0,rootH=0,previous=0,start=performance.now();
let marks=[],studioPaint=null,pictureWidth=0,stepGap=40;
const reduced=()=>motion.matches;
const cameraGain=.30;
let pointerInside=false,hoverStrength=0;
const studioReady=Promise.all([import('./assets/studio.js'),microsoftReady]).then(([{createStudio}])=>{
 studioPaint=createStudio($('#laptop'),drawAppIcon);force=true;
});
function layout(){
 const oldH=rootH;
 width=innerWidth;height=innerHeight;rootH=height;
 marks=[0,5,10.16,13.35,16.84,17.84].map(a=>a*rootH);
 track.style.height=marks[5]+'px';
 dpr=Math.min(devicePixelRatio,1.6);
 stepGap=parseFloat(getComputedStyle(steps).fontSize)*2.28+8;
 pictureWidth=mobile.matches?Math.min(width*1.49,height*.75):Math.min(height*1.248,width*1.31);
 actor.style.setProperty('--size',pictureWidth+'px');
 field.width=Math.round(width*dpr);field.height=Math.round(height*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);
 finale.layout(width,height);
 if(oldH&&oldH!==height&&scrollY<marks[5])window.scrollTo(0,scrollY*height/oldH);
 force=true;
}
function menu(show){
 nav.hidden=!show;toggle.setAttribute('aria-expanded',String(show));
 toggle.lastElementChild.textContent=show?copy('Close','Đóng'):'Menu';
}
toggle.addEventListener('click',e=>{
 menu(nav.hidden);
 if(!nav.hidden&&e.detail===0)nav.querySelector('button').focus({preventScroll:true});
});
document.addEventListener('click',e=>{if(!nav.contains(e.target)&&!toggle.contains(e.target))menu(false)});
document.addEventListener('focusin',e=>{if(!nav.contains(e.target)&&!toggle.contains(e.target))menu(false)});

const yFor=x=>{const i=Math.min(4,Math.max(0,Math.floor(x)));return lerp(marks[i],marks[i+1],x-i)};
const position=y=>{
 const i=marks.findIndex(a=>a>y);
 if(i===-1)return 5;
 return i===0?0:i-1+clamp((y-marks[i-1])/(marks[i]-marks[i-1]));
};
// The tour advances one scene at a time. Free scrolling starts at the top
// of Sovereignty, where scrolling back up returns to the last tour scene.
const inReadingSection=(delta,y=scrollY)=>y>marks[5]+1||(delta>0&&y>=marks[5]-1);
const wheel={last:-Infinity,dir:0,sum:0,lock:0,anchor:0};
const scrollLerp=.065;
let drive=null,glide=null,scrollLimit=0,touch=null,settleTimer;
// The accordion and language switch can change page height without resizing
// the viewport. Avoid forcing layout after every camera transform.
const pageSize=new ResizeObserver(()=>{
 scrollLimit=Math.max(0,document.documentElement.scrollHeight-height);
 oldScroll=-1;
});
pageSize.observe(document.body);
function cancel(){drive?.kill();drive=null;glide=null;clearTimeout(settleTimer)}
function glideBy(delta){
 if(drive)cancel();
 wheel.sum=0;wheel.lock=0;
 // Drop leftover momentum immediately on reversal, including trackpad input.
 if(!glide||(glide.target-glide.y)*delta<0)glide={y:scrollY,target:scrollY};
 glide.target+=delta;
}
function moveScroll(dt){
 if(!glide)return;
 // Yield to browser navigation, focus changes, and native touch scrolling.
 if(Math.abs(scrollY-glide.y)>1){glide=null;return}
 glide.target=Math.max(marks[5],Math.min(scrollLimit,glide.target));
 glide.y=lerp(glide.y,glide.target,1-Math.exp(-60*scrollLerp*dt/1000));
 const done=Math.abs(glide.target-glide.y)<.5;
 window.scrollTo(0,done?glide.target:glide.y);
 if(done)glide=null;
}
function toY(y,duration){
 cancel();
 if(reduced()||duration===0){window.scrollTo(0,y);wheel.lock=0;return}
 const cursor={y:scrollY/rootH};
 drive=gsap.to(cursor,{y:y/rootH,duration,ease:'sine.inOut',
   onUpdate:()=>window.scrollTo(0,cursor.y*rootH),
   onComplete:()=>{drive=null;if(!wheel.sum)wheel.anchor=scrollY}});
}
function go(i,instant=false){
 if(opening)finishOpening(true);
 menu(false);i=Math.max(0,Math.min(5,i));
 const current=position(scrollY),diff=Math.abs(current-i)+Math.max(0,scrollY-marks[5])/height;
 const low=Math.min(i,current),high=Math.max(i,current);
 const seconds=high<=.501?3.1:low<.999?4.14:
   low>=demonstration-.001&&high<=2.001?5.2:low<1.999?2.6:
   low<2.999?2.09:low<3.999?1.79:1.42;
 const duration=instant||reduced()?0:Math.min(3.35,seconds*Math.sqrt(diff));
 wheel.sum=0;
 wheel.lock=performance.now()+duration*1000+90;
 toY(yFor(i),duration);
 // With instant navigation a second keypress can arrive before the next paint.
 if(reduced())setPanel(Math.min(4,i));
}
all('[data-go]').forEach(button=>button.addEventListener('click',()=>{
 if(['#faq','#finale','#footer'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search);
 go(+button.dataset.go===4?5:+button.dataset.go);
}));
// Keep the user's text on the page, including when switching languages.
function setTask(value){
 taskText=value;
 requestBubble.textContent=value||copy('I want to automate this task.','Tôi muốn tự động hóa việc này.');
 requestBubble.title=value;
 const node=$('#workflow-task');
 node.lastChild.textContent=taskText||copy('Run your steps','Làm theo hướng dẫn');
 node.title=taskText;
 node.classList.toggle('user-task',!!taskText);
}
function editPrompt(open){
 promptEditor.hidden=!open;promptCheck.hidden=open;
 const label=open?'editor-title':'prompt-title';
 promptView.setAttribute('aria-labelledby',label);
 if(active!==1.5)return;
 promptView.parentElement.setAttribute('aria-labelledby',label);
 if(open){
   promptField.value=requestBubble.textContent;
   previewTask.disabled=false;
   promptField.focus({preventScroll:true});promptField.select();
 }else{
   $('#edit-request').focus({preventScroll:true});
 }
}
$('#edit-request').addEventListener('click',()=>editPrompt(true));
$('#cancel-request').addEventListener('click',()=>editPrompt(false));
promptField.addEventListener('input',()=>{previewTask.disabled=!promptField.value.trim()});
promptField.addEventListener('keydown',e=>{
 if(e.key==='Escape'){editPrompt(false);return}
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
    e.preventDefault();
    if(!previewTask.disabled)promptView.requestSubmit();
 }
});
promptView.addEventListener('submit',e=>{
 e.preventDefault();
 const task=promptField.value.trim();
 if(!task)return;
 setTask(task===copy('I want to automate this task.','Tôi muốn tự động hóa việc này.')?'':task);
 editPrompt(false);
});
function snap(dir,from){
 const current=position(from);
 const dest=dir>0?(chapters.find(n=>n>current+.0008)??5):(chapters.findLast(n=>n<current-.0008)??0);
 go(dest);
}
window.addEventListener('wheel',e=>{
 if(e.defaultPrevented||!e.cancelable||e.ctrlKey||e.metaKey||e.shiftKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
 if(e.target.closest?.('#directory')||e.target===promptField&&promptField.scrollHeight>promptField.clientHeight+1)return;
 const now=performance.now(),sign=Math.sign(e.deltaY),gap=now-wheel.last;
 if(inReadingSection(sign)){
   if(reduced())return;
   e.preventDefault();
   glideBy(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1));
   return;
 }
 e.preventDefault();
 const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?rootH:1);
 if(now<wheel.lock&&drive){
   if(sign===wheel.dir||gap<140){wheel.last=now;return}
   cancel();wheel.lock=0;
 }
 if(wheel.dir!==sign||gap>770||now-wheel.lock<100){
    if(gap<90&&wheel.dir===sign&&now-wheel.lock<100){wheel.last=now;return}
    wheel.sum=0;wheel.anchor=scrollY;
 }
 wheel.dir=sign;wheel.last=now;
 const nearest=chapters.map(yFor).reduce((best,v)=>Math.abs(v-scrollY)<Math.abs(best-scrollY)?v:best,0);
 if(Math.abs(nearest-scrollY)<2&&wheel.sum===0)wheel.anchor=nearest;
 if(sign<0&&scrollY<1)return;
 // Accumulate intent while maintaining the actual physical scroll position.
 // A short wheel nudge starts the shot, a full gesture carries it to its rest frame.
 wheel.sum+=Math.abs(delta);
 const threshold=Math.min(108,Math.max(84,height*.128));
 const distanceFromMark=Math.abs(scrollY-nearest);
 if(wheel.sum>=threshold||distanceFromMark>height*.27){
   const from=wheel.anchor;wheel.sum=0;snap(sign,from);return;
 }
 const to=Math.min(marks[5],Math.max(0,wheel.anchor+sign*wheel.sum*.34));
 toY(to,.34);
 settleTimer=setTimeout(()=>{wheel.sum=0;toY(nearest,.48)},780);
},{passive:false});
// One vertical touch gesture drives the same timeline as a wheel gesture.
// Let native scrolling handle the bank section, form controls and pinch zoom.
window.addEventListener('touchstart',e=>{
 touch=null;glide=null;
 if(e.touches.length!==1||scrollY>marks[5]+1||e.target.closest('select,input,textarea,#directory'))return;
 const finger=e.touches[0];
 touch={x:finger.clientX,y:finger.clientY,start:scrollY,handled:false};
},{passive:true});
window.addEventListener('touchmove',e=>{
 if(!touch||e.touches.length!==1)return;
 const finger=e.touches[0],dy=touch.y-finger.clientY;
 if(Math.abs(dy)<Math.abs(finger.clientX-touch.x))return;
 if(!touch.handled&&inReadingSection(dy,touch.start)){touch=null;return}
 if(e.cancelable)e.preventDefault();
 if(touch.handled||Math.abs(dy)<24)return;
 touch.handled=true;
 const dir=Math.sign(dy);
 if(drive&&performance.now()<wheel.lock&&dir===wheel.dir)return;
 wheel.dir=dir;
 snap(dir,touch.start);
},{passive:false});
for(const action of ['touchend','touchcancel'])window.addEventListener(action,()=>{touch=null},{passive:true});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!agentTools.hidden){showAgentTools(false);optionsButton.focus({preventScroll:true});return}
 if(e.key==='Escape'&&!nav.hidden){menu(false);toggle.focus({preventScroll:true});return}
 if(e.target.matches('select,input,summary,button')&&e.key===' '||e.target.matches('select,input,textarea')||e.ctrlKey||e.altKey||e.metaKey)return;
 const idx=nearestChapter(position(scrollY));
 const delta={ArrowDown:64,ArrowUp:-64,PageDown:height*.86,PageUp:-height*.86,' ':(e.shiftKey?-1:1)*height*.86}[e.key];
 if(inReadingSection(1)&&e.key==='End'){cancel();return}
 if(delta&&inReadingSection(delta)){
   if(!reduced()){e.preventDefault();glideBy(delta)}
   return;
 }
 const step=chapters.indexOf(idx),up=chapters[step-1]??0,down=chapters[step+1]??5;
 const map={ArrowDown:down,' ':e.shiftKey?up:down,ArrowUp:up,PageDown:down,PageUp:up,Home:0,End:5};
 if(e.key in map){e.preventDefault();if(!e.repeat)go(map[e.key])}
});
function nearestChapter(n){
 return chapters.reduce((best,chapter)=>Math.abs(n-chapter)<=Math.abs(n-best)?chapter:best);
}
function setPanel(i){
 if(i===active)return;
 if(i!==3)showAgentTools(false);
 const step=i>=1&&i<2?1:i;
 active=i;context.inert=i!==.5;studio.inert=step!==1;panels.forEach((el,j)=>el.inert=step!==j);
 offerView.inert=i!==1;promptView.inert=i!==1.5;demoView.inert=i!==demonstration;
 if(i!==1.5&&!promptEditor.hidden)editPrompt(false);
 offerView.parentElement.setAttribute('aria-labelledby',i===demonstration?'recorder-title':i===1.5?'prompt-title':'suggestion-title');
 panels[1].setAttribute('aria-labelledby',i===demonstration?'demo-caption-title':i===1.5?'prompt-caption-title':'suggest-title');
 steps.inert=step<1||step===4;outro.inert=step!==4;
 const section=i>0&&i<4 ? .5 : i;
 anchors.forEach(el=>{
   const current=nav.contains(el)?section:steps.contains(el)?step:i;
   if(+el.dataset.go===current)el.setAttribute('aria-current','step');
   else el.removeAttribute('aria-current');
 });
}
const approval=$('#approval'),schedule=$('#schedule'),repeat=$('#repeat'),runTime=$('#run-time');
const agentCard=$('.agent-card'),optionsButton=$('#agent-options'),agentTools=$('#agent-tools'),runButton=$('#run-preview');
repeat.replaceChildren(...Array.from(schedule.options,o=>o.cloneNode(true)));
let vi=false,paused=false,runState='ready',runTimer,runs=0;
const copy=(en,vn)=>vi?vn:en;
const templates=[
 ['.intro h2','AI agent hiểu cách bạn <br>làm việc và chủ động hỗ trợ.'],
 ['.intro p','ATOMS nhận biết những công&nbsp;việc bạn thường lặp&nbsp;lại và đề xuất workflow phù&nbsp;hợp trước khi bạn yêu cầu.'],
 ['#connect-title','Kết nối với <br>ATOMS.'],
 ['.connect-copy .lead','ATOMS hiểu vai trò, trách nhiệm của bạn và quy định của công ty.'],
 ['.services strong','Ứng dụng đã kết nối'],
 ['.services span','ATOMS biết bạn đang làm gì và phối hợp với ai.'],
 ['.activity strong','Nhật ký hoạt động trên thiết bị'],
 ['.activity span','ATOMS nhận biết các thao tác bạn thường lặp lại và tần suất thực hiện.'],
 ['.screen strong','Quyền xem màn hình'],
 ['.screen span','Khi được bạn cho phép, ATOMS nhận ra bước nào bạn cần hỗ trợ.'],
 ['.privacy span','ATOMS bảo vệ dữ liệu của bạn và chỉ truy cập trong phạm vi bạn cho phép.'],
 ['.next','Xem gợi ý '],['.tour','Cách hoạt động '],
 ['.suggestion-source small','Vừa xong'],
 ['#suggestion-title','Bạn muốn tự động hóa việc này?'],
 ['.suggestion p','Bạn thường lặp lại các bước này. ATOMS đã chuẩn bị một workflow để bạn xem xét.'],
 ['.suggestion-actions button','Xem workflow '],
 ['#editor-title','Bạn muốn tối ưu việc gì?'],['.composer-foot small','Xem thử trên máy'],
 ['#edit-request','Sửa yêu cầu'],['#cancel-request','Hủy'],['#accept-request','Đúng, xem thử '],
 ['#prompt-caption-title','Hoặc cho ATOMS biết<br>bạn muốn tối ưu việc gì.'],
 ['.prompt-caption p','ATOMS hỏi lại để xác nhận yêu cầu của bạn.'],
 ['#demo-caption-title','Hoặc làm mẫu để<br>agent học theo.'],
 ['.demo-caption p','Bạn có thể ghi màn hình hoặc tải video có sẵn lên.'],
 ['#suggest-title','ATOMS chủ động gợi ý.'],
 ['.suggest p','ATOMS chủ động đề xuất workflow. Bạn quyết định có áp dụng hay không.'],
 ['.build h2','Thiết lập workflow.'],['.build p','Bạn chọn lịch chạy và quyết định khi nào ATOMS cần chờ bạn phê duyệt.'],
 ['.node:first-child small','Lịch chạy'],['label[for="schedule"]','Chọn lịch chạy'],
 ['#review-title','Agent đã sẵn sàng.'],
 ['#result-copy','Đặt lịch lặp lại hoặc chạy thử. Bản xem thử không truy cập ứng dụng hay dữ liệu của bạn.'],
 ['.repeat-row label','Lặp lại'],['#agent-tools [data-go]','Sửa workflow'],['#reset-preview','Đặt lại bản thử'],
 ['.end-links button','Tìm hiểu ATOMS '],['.outro p','Tạo AI agent đầu tiên.'],
 ['#bank-heading','Bốn trụ cột<br>chủ quyền số.'],
 ['#data-sovereignty','Chủ quyền <br>dữ liệu'],
 ['#infrastructure-sovereignty','Chủ quyền <br>hạ tầng'],
 ['#ai-sovereignty','Chủ quyền <br>AI'],
 ['#software-sovereignty','Chủ quyền <br>phần mềm'],
 ['.summary','ATOMS là AI agent factory giúp bạn tạo và triển khai các AI agent cho công việc hằng ngày. Mỗi agent hiểu rõ vai trò, thói quen và những việc bạn ưu tiên, từ đó chủ động đưa ra lời khuyên trước khi bạn yêu cầu. Các agent tuân thủ chính sách bảo mật của công ty và chỉ truy cập dữ liệu bạn cho phép.'],
 ['.try','Mở Factory '],['.outro .try','Mở Factory '],['.event-intro','Phát triển cho'],
 ['.bank-rule small','Ứng dụng'],['.bank-rule b','Đã kết nối'],['.routine small','Thao tác'],['.routine b','Lặp lại'],['.secure small','Quyền truy cập'],['.secure b','Bạn quyết định']
].map(([selector,vn])=>{
 const el=$(selector);
 if(!el)return ()=>{};
 const text=(el.querySelector('svg')||el.matches('.tour'))?[...el.childNodes].find(k=>k.nodeType===3&&k.textContent.trim()):null;
 const english=text?text.textContent:el.innerHTML;
 return ()=>{if(text)text.textContent=copy(english,vn);else el.innerHTML=copy(english,vn)};
});
const viCards={
 'Team inbox':'Hộp thư nhóm','Draft ready':'Bản nháp','Shared files':'Tệp đã chia sẻ','Recent activity':'Hoạt động gần đây',
 'Recurring tasks':'Việc định kỳ','Every weekday':'Ngày làm việc','Documents':'Tài liệu','Ready for review':'Chờ bạn duyệt',
 'Task status':'Tiến độ','In progress':'Đang xử lý','Work notes':'Ghi chú','Summary ready':'Đã tóm tắt',
 'Team chat':'Chat nhóm','3 new replies':'3 phản hồi mới','Sales deck':'Bài trình bày','12 slides':'12 trang chiếu',
 'Project brief':'Mô tả dự án','2 edits pending':'2 chỉnh sửa chờ duyệt','Follow-up':'Thư nhắc','Send at 9 AM':'Gửi lúc 9 giờ',
 'Project files':'Tệp dự án','Just synced':'Vừa đồng bộ','Monthly budget':'Ngân sách tháng','Totals updated':'Đã cập nhật tổng'
};
function setLanguage(value){
 vi=value==='vi';document.documentElement.lang=value;
 try { sessionStorage.setItem('atoms.language',value) } catch { /* Storage is optional. */ }
 const assistant=document.body.dataset.paEntry==='true';
 const entry=assistant?'/?view=pa&lang='+value:document.body.dataset.signedIn?'/?view=agents&intro=1'+(vi?'&lang=vi':''):vi?'/login?lang=vi':'/login';
 all('a.try, a.agent-open').forEach(link=>link.href=entry);
 document.title=copy('ATOMS — AI agents that understand your work','ATOMS — AI agent hiểu cách bạn làm việc và chủ động hỗ trợ');
 all('.steps button').forEach((el,i)=>el.ariaLabel=copy(['Step 1, see the suggestion','Step 2, adjust your workflow','Step 3, try your agent'][i],['Bước 1, xem gợi ý','Bước 2, thiết lập workflow','Bước 3, chạy thử agent'][i]));
 all('[data-lang]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.lang===value)));
 for(const apply of templates)apply();
 finale.language(vi);
 $('.event-pause').ariaLabel=copy('Pause logo animation','Tạm dừng dải logo');
 all('#directory [data-vi], #demo-view [data-vi], .faq [data-vi], .horizon-footer [data-vi]').forEach(el=>{
   el.dataset.en??=el.textContent;
   el.textContent=copy(el.dataset.en,el.dataset.vi);
   if(nav.contains(el))el.ariaLabel=el.textContent;
 });
 all('.pillars p').forEach(el=>{el.dataset.vi??=el.textContent;el.textContent=copy(el.dataset.en,el.dataset.vi);el.lang=value});
 all('.holo .item-title,.holo .detail').forEach(el=>{el.dataset.en??=el.textContent;el.textContent=copy(el.dataset.en,viCards[el.dataset.en]||el.dataset.en)});
 for(const control of [schedule,repeat]){
   for(const o of control.options){
     o.dataset.en??=o.textContent;
     o.textContent=copy(o.dataset.en,{daily:'Hằng ngày',weekdays:'Thứ 2–6',weekly:'Hằng tuần',monthly:'Hằng tháng'}[o.value]);
   }
 }
 all('.node').slice(1).forEach((el,i)=>{const s=el.querySelector('span:last-of-type:not(.app-icon)');s.dataset.en??=s.lastChild.textContent;s.lastChild.textContent=copy(s.dataset.en,['Đọc dữ liệu đã chọn','Làm theo hướng dẫn','Chờ bạn duyệt'][i]);s.querySelector('small').textContent=copy(['Sources','Tasks','Approval'][i],['Nguồn dữ liệu','Tác vụ','Phê duyệt'][i])});
 all('.steps button span').forEach(e=>e.textContent=copy('Step ','Bước '));
 $('.agent-open').ariaLabel=assistant?copy('Try now','Trải nghiệm ngay'):copy('Open Factory','Mở Factory');
 if(assistant){
   all('a.try').forEach(link=>{
     const node=link.querySelector('span')||[...link.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
     if(node)node.textContent=copy('Try now','Trải nghiệm ngay')+' ';
   });
   let signIn=$('#directory .pa-login');
   if(!signIn){
     signIn=document.createElement('a');
     signIn.className='pa-login';
     $('#directory').append(signIn);
   }
   signIn.textContent=copy('Sign in','Đăng nhập');
   signIn.href=vi?'/login?lang=vi':'/login';
 }
 $('.rail [data-go="3"]').ariaLabel=copy('Agent','Chạy thử agent');
 optionsButton.ariaLabel=copy('Agent options','Tùy chọn agent');
 runTime.ariaLabel=copy('Run time','Giờ chạy');
 $('.rail [data-go="0.5"]').ariaLabel=copy('Connect with ATOMS','Kết nối với ATOMS');
 $('.rail [data-go="1"]').ariaLabel=copy('Suggestion','Gợi ý của ATOMS');
 $('.rail [data-go="1.5"]').ariaLabel=copy('Prompt','Viết prompt');
 $('.rail [data-go="1.75"]').ariaLabel=copy('Demonstration','Làm mẫu');
 previewTask.ariaLabel=copy('Review request','Xem lại yêu cầu');
 promptField.placeholder=copy('Describe your task…','Mô tả công việc của bạn…');
 setTask(taskText);
 menu(false);setReview();force=true;
}
all('[data-lang]').forEach(el=>el.addEventListener('click',()=>{
 setLanguage(el.dataset.lang);
 const url=new URL(location.href);
 if(vi)url.searchParams.set('lang','vi');
 else url.searchParams.delete('lang');
 history.replaceState(history.state,'',url);
}));
// Local preview only. A run animates the card without scheduling jobs or
// reading any connected service. Both selectors share the same repeat rule.
function setReview(){
 const manual=approval.checked;
 $('#prompt-title').textContent=manual?
    copy('Should I handle the repeated steps and wait for your approval?','Bạn muốn ATOMS xử lý các bước lặp lại rồi chờ bạn duyệt kết quả?'):
    copy('Should I run these steps without waiting for your approval?','Bạn muốn ATOMS tự xử lý các bước này mà không cần chờ duyệt?');
 approval.previousElementSibling.lastChild.textContent=manual?copy('Wait for approval','Chờ bạn duyệt'):copy('Run automatically','Tự động chạy');
 $('.agent-description').textContent=manual?
    copy('Handles recurring tasks and waits for you to approve the results.','Xử lý các việc lặp lại và chờ bạn duyệt kết quả sau mỗi lần chạy.'):
    copy('Completes recurring tasks on your schedule without waiting for approval.','Tự động hoàn thành các việc lặp lại theo lịch bạn đặt mà không cần chờ duyệt.');
 repeat.value=schedule.value;
 runTime.disabled=paused;
 $('#schedule-state').textContent=paused?copy('Resume schedule','Bật lại lịch chạy'):copy('Pause schedule','Tạm dừng lịch chạy');
 agentCard.dataset.paused=String(paused);
 const state=runState==='ready'&&paused?'paused':runState;
 agentCard.dataset.run=state;
 const states={
   ready:[copy('Ready','Sẵn sàng'),copy('Run','Chạy thử')],
   paused:[copy('Paused','Đã dừng'),copy('Run','Chạy thử')],
   running:[copy('Running','Đang chạy'),copy('Stop','Dừng')],
   waiting:[copy('For review','Chờ duyệt'),copy('Approve','Duyệt')],
   done:[copy('Complete','Hoàn tất'),copy('Run again','Chạy lại')]
 };
 $('.run-state').textContent=states[state][0];
 $('.run-history').textContent=runState==='running'||runState==='waiting'?copy('Preview','Chạy thử'):
    runs?copy(runs+(runs===1?' run':' runs'),runs+' lượt chạy'):copy('Never run','Chưa chạy');
 runButton.querySelector('span').textContent=states[state][1];
}
function showAgentTools(open){
 agentTools.hidden=!open;
 optionsButton.setAttribute('aria-expanded',String(open));
}
optionsButton.addEventListener('click',()=>showAgentTools(agentTools.hidden));
for(const eventName of ['click','focusin']){
 document.addEventListener(eventName,e=>{
   if(!agentTools.hidden&&!optionsButton.contains(e.target)&&(!agentTools.contains(e.target)||eventName==='click'))showAgentTools(false);
 });
}
function clearRun(){
 clearTimeout(runTimer);
 runState='ready';
 setReview();
}
for(const control of [schedule,repeat,approval,runTime]){
 control.addEventListener('change',()=>{
   if(control===repeat)schedule.value=repeat.value;
   if(control===schedule||control===repeat)paused=false;
   if(control===runTime&&!runTime.value)runTime.value=runTime.defaultValue;
   clearRun();
 });
}
$('#schedule-state').addEventListener('click',()=>{paused=!paused;clearRun()});
function resetPreview(){
 promptField.value='';previewTask.disabled=true;setTask('');
 paused=false;runs=0;approval.checked=true;schedule.selectedIndex=0;
 runTime.value=runTime.defaultValue;clearRun();
}
$('#reset-preview').addEventListener('click',resetPreview);
function finishRun(){
 runState='done';runs++;setReview();
}
runButton.addEventListener('click',()=>{
 if(runState==='running'){clearRun();return}
 if(runState==='waiting'){finishRun();return}
 if(!runTime.reportValidity())return;
 runState='running';setReview();
 runTimer=setTimeout(()=>{
    if(!approval.checked){finishRun();return}
    runState='waiting';setReview();
 },reduced()?250:1750);
});
$('.ticker').append($('.ticker div').cloneNode(true));
const logoCopy=$('.event-logos').cloneNode(true);
logoCopy.setAttribute('aria-hidden','true');
$('.event-track').append(logoCopy);
$('.faq-bob').append($('.agent-banner .bot').cloneNode(true));
const faqButtons=all('.faq-item button');
for(const button of faqButtons){
 button.addEventListener('click',()=>{
   const expand=button.getAttribute('aria-expanded')==='false';
   for(const item of faqButtons){
     const open=expand&&item===button;
     item.setAttribute('aria-expanded',String(open));
     document.getElementById(item.getAttribute('aria-controls')).setAttribute('aria-hidden',String(!open));
   }
 });
}
$('.event-pause').addEventListener('click',e=>{
 // Mouse hover pauses only until the pointer leaves. Touch and keyboard toggle.
 if(e.pointerType==='mouse'&&e.detail>0)return;
 const control=e.currentTarget;
 control.setAttribute('aria-pressed',String(control.getAttribute('aria-pressed')!=='true'));
});

const introCopy=$('.intro'),word=$('h1'),tour=$('.tour');
const heading=$('.intro h2'),loader=$('#loader'),loadLine=$('.loading-line'),meter=$('.loading-percent');
const pageContent=[$('main'),$('header')];
let opening=true,loaded=0,readyAt=0,loadProgress=0,headlineShift=0,firstFrame=0;
function beginOpening(){
 opening=true;
 readyAt=loadProgress=headlineShift=firstFrame=0;
 loader.hidden=false;
 loader.removeAttribute('style');
 loader.setAttribute('aria-label',copy('Loading ATOMS','Đang tải ATOMS'));
 document.body.classList.add('opening');
 pageContent.forEach(el=>el.inert=true);
}
function finishOpening(skip){
 if(!opening)return;
 opening=false;
 lightField.reveal=1;
 document.body.classList.remove('opening');
 pageContent.forEach(el=>el.inert=false);
 loader.hidden=true;
 heading.classList.remove('placed');
 heading.style.removeProperty('--lift');
 for(const name of ['--cover','--ready','--arrival'])document.body.style.removeProperty(name);
 if(skip)start=performance.now()-3000;
 force=true;
}
function showOpening(now,dt){
 if(!firstFrame)firstFrame=now;
 const elapsed=now-firstFrame;
 if(reduced()||scrollY>1){finishOpening(true);return}
 if(force||!headlineShift){
    headlineShift=height*(mobile.matches?.27:.5)-introCopy.offsetTop-heading.offsetHeight*.5;
 }
 // Loading progress is gated by the images, fonts and the renderer. Allow
 // missing assets to fall back instead of leaving the page behind a loader.
 const target=elapsed>5800?1:Math.min(.09+.91*loaded,ramp(0,2060,elapsed));
 loadProgress=Math.max(loadProgress,Math.min(target,loadProgress+.00115*dt));
 const percent=Math.floor(100*loadProgress);
 if(loader.getAttribute('aria-valuenow')!==String(percent)){
   meter.textContent=percent+'%';loader.setAttribute('aria-valuenow',String(percent));
 }
 loadLine.setAttribute('stroke-dashoffset',100*(1-loadProgress));
 loader.style.setProperty('--turn',(-10*(1-loadProgress))+'deg');
 if(percent===100&&!readyAt){readyAt=now;start=now}
 if(!readyAt)start=now;
 const age=readyAt?now-readyAt:0;
 const fade=ramp(160,750,age);
 loader.style.setProperty('--float',-fade*16+'px');
 loader.style.setProperty('--vapor',fade*8+'px');
 loader.style.setProperty('--symbol',1-fade);
 loader.style.setProperty('--counter',1-ramp(80,400,age));
 heading.style.setProperty('--lift',headlineShift*(1-ramp(180,1310,age))+'px');
 if(elapsed===0)heading.classList.add('placed');
 document.body.style.setProperty('--cover',1-ramp(95,1120,age));
 document.body.style.setProperty('--arrival',ramp(170,780,age));
 document.body.style.setProperty('--ready',ramp(840,1600,age));
 lightField.reveal=ramp(600,1510,age);
 if(age>=1610)finishOpening(false);
}
loader.addEventListener('click',()=>finishOpening(true));
document.addEventListener('keydown',e=>{
 if(opening&&['Escape','Tab'].includes(e.key))finishOpening(true);
});
const neutral=word.cloneNode(true);
neutral.setAttribute('aria-hidden','true');neutral.className='neutral';
word.after(neutral);
const stepButtons=all('.steps button'),captions=all('.panel > .caption:first-child');

let force=true,lastStudies=-Infinity,oldP=-1,oldScroll=-1,lastCamera=-1;
let pillarsVisible=false;
const pillarObserver=new IntersectionObserver(([entry])=>{pillarsVisible=entry.isIntersecting},{rootMargin:'100px 0px'});
pillarObserver.observe($('.pillars'));
function paint(el,opacity,transform){
 const visible=opacity>.001;
 const state=visible?'visible':'hidden';
 if(el.style.visibility!==state)el.style.visibility=state;
 if(!visible){el.style.opacity=0;return}
 el.style.opacity=opacity;
 if(transform!==undefined)el.style.transform=transform;
}
const rise=y=>'translate3d(0,'+y+'px,0)';
function direct(p,intro,small){
 const promptAmount=clamp((slide-1)*2);
 const demoAmount=clamp((slide-1.5)/(demonstration-1.5));
 setPanel(Math.min(4,nearestChapter(slide)));
 wipePrompt(promptAmount+demoAmount);
 stage.classList.toggle('depart',p>=5);
 stage.style.transform=p>4?rise((4-p)*height):'none';
 const arrive=ramp(.823,.991,p);
 document.body.classList.toggle('in-bank',p>=4.91);
 document.body.classList.toggle('film',p>.665&&p<1.28);
 steps.classList.toggle('on-film',p<1.32);
 theater.style.setProperty('--paper',(1-ramp(.493,.684,p)+.64*ramp(1.35,1.57,p))*(1-ramp(4,4.94,p)));
 paint(photo,1-(portrait?ramp(.705,.736,p):ramp(.628,.704,p)));
 const defocus=ramp(.592,.654,p)*(1-ramp(.689,.736,p));
 photo.style.filter=defocus>.01?'blur('+defocus*(small?5:9)+'px)':'none';
 if(small){
    const compact=ramp(.04,.475,slide)*(1-ramp(.018,.38,p));
    photo.style.setProperty('--top',(21-compact*.7-22*ramp(.455,.619,p))+'%');
    photo.style.setProperty('--base',(62-compact*14.5)+'%');
 }
 const depart=ramp(.018,.24,slide);
 const headingLift=rise(-depart*height*.11+17*(1-intro));
 paint(introCopy,intro*(1-depart),rise(-depart*height*.085));
 const logoAlpha=intro*(1-depart);
 paint(word,logoAlpha,headingLift);
 paint(neutral,small?0:logoAlpha,headingLift);
 paint(tour,logoAlpha,headingLift);
 const arriveContext=ramp(.14,.351,slide), exitContext=ramp(.035,.284,p);
 paint(context,arriveContext*(1-exitContext),rise((1-arriveContext)*36-exitContext*45));
 if(slide>.13&&p<.3){
    const open=ramp(.17,.34,slide);
    paint(connections,open,rise(22*(1-open))+' scale('+(1-.023*(1-open))+')');
    contextRows.forEach((row,i)=>{
      const appear=ramp(.14+i*.035,.282+i*.035,slide);
      const item=i>=2&&i<=4;
      paint(row,appear,item?'translate3d('+(16*(1-appear))+'px,0,0)':rise(18*(1-appear)));
    });
 }
 const revealShot=ramp(.531,.622,p);
 // A short traveling matte keeps the reverse angle out of the actor's face.
 if(p>.45&&p<.705){
   const seam=107-132*ramp(small?.556:.517,.706,p);
   studio.style.maskImage='linear-gradient(100deg,transparent '+(seam-9)+'%,black '+(seam+10)+'%)';
 }else studio.style.maskImage='none';
 paint(studio,Math.max(p>.45?.002:0,revealShot)*(1-ramp(1.316,1.571,p)));
 studio.style.setProperty('--shade',1-ramp(1.04,1.32,p));
 paint(steps,arrive*(1-ramp(3.18,3.8,p)));
 const stepOffset=ramp(1.24,1.89,p)+ramp(2.24,2.89,p);
 steps.style.transform=rise(small?0:-stepOffset*stepGap);
 stepButtons.forEach((el,i)=>el.style.setProperty('--fill',clamp(p-i-.76)));
 const reveal=arrive,zoom=ramp(1.06,1.41,p);
 paint(panels[1],reveal*(1-zoom),rise((1-reveal)*55-zoom*41));
 const fadeOffer=ramp(.1,.46,promptAmount),showPrompt=ramp(.47,.88,promptAmount);
 paint(captions[0],1-fadeOffer,rise(-fadeOffer*18));
 const hidePrompt=ramp(.1,.46,demoAmount),showDemo=ramp(.47,.88,demoAmount);
 paint(promptCaption,showPrompt*(1-hidePrompt),rise((1-showPrompt-hidePrompt)*18));
 paint(demoCaption,showDemo,rise((1-showDemo)*18));
 paint(panels[2],ramp(1.28,1.58,p)*(1-ramp(2.48,2.81,p)));
 if(p>1.26&&p<2.82){
   const textIn=ramp(1.63,1.97,p),textOut=ramp(2.04,2.35,p);
   paint(captions[1],textIn*(1-textOut),rise((1-textIn)*50-textOut*50));
   nodes.forEach((node,i)=>{
     // Connect only settled cards. Retract all three wires, including the
     // moving dot, before the first card tilts away. This reverses on scroll.
     if(i%2){
       const j=(i-1)/2;
       const draw=ramp(1.723+j*.088,1.821+j*.088,p);
       const retract=ramp(2.003+j*.025,2.085+j*.025,p);
       const length=draw*(1-retract);
       node.style.transformOrigin=p<=2?'left':'right';
       paint(node,ramp(.04,.81,length),'scaleX('+length+')');
       return;
     }
     const u=ramp(1.324+i*.052,1.674+i*.052,p),v=ramp(2.145+i*.026,2.575+i*.032,p);
     const x=(3-i)*12*(1-u)+(5-i)*12*v;
     const y=(1-u)*((i%4)-2)*7+Math.sin(Math.PI*v)*-7;
     const tr='translate3d('+x+'cqw,'+y+'cqw,0) rotateY('+(-64*(1-u)+68*v)+'deg) rotateX('+(19*(1-u+v))+'deg) scale('+(1-.48*(1-u)-.58*v)+')';
     paint(node,u*(1-v),tr);
   });
 }
 const unfold=ramp(2.44,2.973,p),close=ramp(3.08,3.93,p);
 paint(panels[3],unfold);
 if(p>=2.44){
   const textIn=ramp(2.6,2.98,p),textOut=ramp(3.07,3.46,p);
   paint(captions[2],textIn*(1-textOut),rise((1-textIn)*50-textOut*50));
   const shift=small?0:(.5*width-agentCard.offsetLeft)*close;
   agentCard.style.transform='perspective(1120px) translate3d('+(shift+width*.09*(1-unfold))+'px,'+((1-unfold)*-34-close*height*.012)+'px,0) rotateY('+(-56*(1-unfold))+'deg) rotateX('+(27*(1-unfold))+'deg) scale('+(.46+.54*unfold-.08*close)+')';
 }
 const end=ramp(3.27,3.98,p);
 paint(outro,end,'translateY('+(105*(1-end))+'%) scale('+(1-.09*(1-end))+')');
 rail.classList.toggle('expanded',p>=3.82);
}
function tick(now){
 const dt=Math.min(80,now-previous);previous=now;
 moveScroll(dt);
 if(opening)showOpening(now,dt);
 const small=mobile.matches,still=reduced(),time=still?0:now,elapsed=still?4500:Math.max(0,now-start);
 const real=position(scrollY);
 const close=nearestChapter(real);
 const target=(still&&real<4||Math.abs(real-close)<.0008)?close:real;
 slide=still||target>=4?target:lerp(slide,target,1-Math.exp(-dt*.028));
 if(Math.abs(slide-target)<.0005)slide=target;
 // The laptop stays in frame until the example gives way to the workflow.
 const p=slide<1?Math.max(0,slide*2-1):slide<2?1+clamp((slide-demonstration)/(2-demonstration)):slide;
 const approach=ramp(0,.50,slide);
 const dirty=force||slide!==oldP,cameraChanged=force||p!==lastCamera;
 const oldX=px,oldY=py;
 const follow=1-Math.exp(-dt*.0052);
 px=still?0:lerp(px,pointerX,follow);
 py=still?0:lerp(py,pointerY,follow);
 if(Math.abs(px-pointerX)<.0001&&!still)px=pointerX;
 if(Math.abs(py-pointerY)<.0001&&!still)py=pointerY;
 const pointerChanged=oldX!==px||oldY!==py;
 hoverStrength=still?0:lerp(hoverStrength,pointerInside?1:0,1-Math.exp(-dt*(pointerInside?.008:.004)));
 const atEnd=finale.paint(now,px,py,force);
 if(!atEnd&&(!still||force))lightField.paint(time,width/height,px,py,force||pointerChanged,hoverStrength,p<.76);
 if(force||pointerChanged){
   lightField.mouse[0]=px;lightField.mouse[1]=py;
   studio.style.setProperty('--look-x',px.toFixed(4));
 }
 if(dirty||elapsed<2950)direct(p,opening?1:ramp(60,780,elapsed),small);
 if(force||oldScroll!==scrollY){
   oldScroll=scrollY;
   const tail=scrollLimit-marks[4];
   rail.style.setProperty('--fill',.293+.707*clamp((scrollY-marks[4])/Math.max(1,tail)));
 }
 if(p<.76){
    const pan=ramp(.468,.736,p);
    const shoulder=ramp(.565,.69,p);
    const rest=approach*(1-ramp(.04,.425,p));
    // Keep a clear strip on either side of the face for the Connect reveal.
    const restSpan=small?pictureWidth*.776:Math.min(pictureWidth*.966,width*.854);
    const zoom=1+.032*(1-ramp(0,1510,elapsed))+.358*ramp(.376,.54,p)+pan*.565+.19*shoulder-rest*(1-restSpan/pictureWidth);
    const baseX=small?.5:.546+.088*clamp((1.68-width/height)/.67);
    const firstX=opening?lerp(.5,baseX,ramp(370,1440,elapsed)):baseX;
    const cx=lerp(firstX,small?.5:.714,approach*(1-ramp(.34,.674,p)));
    // Move the camera as one unit. The parallax eases out before the turn.
    const travel=pictureWidth*cameraGain*(1-ramp(.045,.32,p));
    const dx=(cx-.5)*width-pan*width*(small?.938:.442)-px*travel*.012;
    const compact=small?0:rest*(1-ramp(1.04,1.42,width/height));
    const baseY=small?height*(.019-.095*rest):height*.51-pictureWidth*13/30+2+rest*(.023*height+(pictureWidth*.966-restSpan)*13/30);
    if(dirty)portraitCanvas.style.maskImage=compact>0?'linear-gradient(black '+(100-20*compact)+'%,rgba(0,0,0,'+(1-compact)+') 99%)':'';
    const dy=lerp(baseY,height*.023,compact)+(.044*ramp(.38,.481,p)-pan*.211+shoulder*(small?.08:.155))*height+py*travel*.008;
    actor.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+zoom+')';
    const span=pictureWidth*zoom;
    const bounds=lightField.bounds;
    bounds[0]=.5+(dx-span/2)/width;bounds[1]=.5+(dy-span/3)/height;
    bounds[2]=span/width;bounds[3]=span*2/3/height;
    if((!opening||elapsed>120)&&(dirty||!still&&p<.31)){
      if(slide<.4||oldP<.4||force)moveCards(still?0:time-start,px*.52,py*.52,opening?ramp(720,1610,elapsed):ramp(55,1280,elapsed),p,small,cx,!!portrait,approach);
      if(dirty||(!still&&slide>.24&&p<.25))moveProducts(slide,p,small,actor.classList.contains('has-gl'),restSpan,dt);
      if(!portrait?.(p,pictureWidth,dpr,approach,time,small))portraitImage.style.opacity=1;
    }
 }
 if(studioPaint&&p>.45&&p<1.61&&(dirty||pointerChanged)){
   studioPaint(p,width,height,px*cameraGain,py*cameraGain,ramp(1.5,demonstration,slide));
 }
 if(cameraChanged&&(p>1&&p<4.73||lastCamera>1&&lastCamera<4.73)){
   stream(still?0:p,width,height,small);
 }
 if(pillarsVisible&&(force||now-lastStudies>32&&(!still||lastStudies===-Infinity))){
   drawStudies(time);lastStudies=now;
 }
 oldP=slide;lastCamera=p;force=false;
 requestAnimationFrame(tick);
}
window.addEventListener('pointermove',e=>{
 if(e.pointerType!=='mouse'||reduced())return;
 pointerInside=true;
 pointerX=e.clientX/width*2-1;pointerY=e.clientY/height*2-1;
},{passive:true});
function centerView(){pointerInside=false;pointerX=pointerY=0}
document.addEventListener('pointerleave',centerView);
window.addEventListener('blur',centerView);
window.addEventListener('resize',layout);
motion.addEventListener('change',()=>{cancel();centerView();force=true});
layout();
setLanguage(new URLSearchParams(location.search).get('lang')==='vi'?'vi':'en');
// Public /login links and bookmarks from the previous tour.
const chapterLinks=new Map([
 ['#connect',.5],['#product',.5],['#suggestion',1],['#prompt',1.5],
 ['#demo',demonstration],['#workflow',2],['#agent',3],['#team',3],['#sovereignty',5]
]);
function openChapter(){
 if(location.hash==='#faq'){
   cancel();finishOpening(true);menu(false);$(location.hash).scrollIntoView();
   return;
 }
 if(location.hash==='#finale'||location.hash==='#footer'){
   cancel();finishOpening(true);finale.open(location.hash==='#footer');
   return;
 }
 const chapter=chapterLinks.get(location.hash);
 if(chapter!==undefined)go(chapter,true);
}
window.addEventListener('hashchange',openChapter);
openChapter();
if(!reduced()){
 const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){
     gsap.fromTo(entry.target,{y:58,opacity:0,rotateX:-12},{y:0,opacity:1,rotateX:0,ease:'power3.out',duration:1,delay:.09*Number(entry.target.querySelector('.count').textContent)-.09,clearProps:'transform,opacity'});
     observer.unobserve(entry.target);
   }
 },{threshold:.025});
 all('.pillars article').forEach(el=>observer.observe(el));
}
slide=position(scrollY);
const resources=[portraitImage.decode(),figureReady,studioReady,$('.reverse').decode(),document.fonts.ready];
let completed=0;
function resourceReady(){loaded=++completed/resources.length;force=true}
resources.forEach(resource=>resource.then(resourceReady,resourceReady));
if(reduced()||scrollY>1)finishOpening(true);
else beginOpening();
requestAnimationFrame(tick);
