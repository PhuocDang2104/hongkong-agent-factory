import * as T from './three.module.min.js';

// Both the portrait and the orbiting cards read the light at the same
// screen coordinates. Use a single, linearly filtered texture for all panes.
const lightShader=`
 uniform sampler2D lightMapField;
 uniform vec4 bounds;
 uniform vec2 look;
 float illumination(vec2 subject){
    return texture2D(lightMapField,bounds.xy+subject*bounds.zw).r;
 }`;

// One pass over the studio plates. The ink moves in subject space so the
// halftone travels with the camera, including on a reversed scroll.
const fragmentShader=`${lightShader}
 uniform sampler2D front,turn;
 uniform float progress,connect,reveal;
 uniform vec4 profile,travel,jacket;
 uniform vec2 mandible;
 varying vec2 coord;
 float hash(vec2 q){return fract(sin(dot(q,vec2(19.79,351.41)))*17483.33);}
 float value(vec3 c){return clamp(1.-dot(c,vec3(.27,.62,.11)),0.,1.);}
 vec3 angle(vec2 r,float frame){
    vec2 tile=vec2(mod(frame,3.),floor(frame/3.));
    return textureLod(turn,(tile+clamp(r,.009,.991))/vec2(3.,2.),0.).rgb;
 }
 // The six camera views are square, the portrait canvas is 3:2.
 // Use the same physical scale on both axes for the entire head. Only
 // overscan the jacket, below the lowest jawline in all six views.
 vec3 plate(vec2 uv){
    vec3 color=textureLod(front,uv,0.).rgb;
    if(progress>.38){
       float f=clamp((progress-.425)*22.6,0.,5.);
       float a=min(floor(f),4.), phase=f-a;
       vec2 r=vec2(.505-(uv.x-.5)*1.95,.027+uv.y*1.30);
       float coat=max(0.,r.y-.835);
       r.y-=coat*coat/(coat+.194);
       r.x=.5+(r.x-.5)/(1.+coat*.84);

       // Track the ear's arc separately from the silhouette. At the nose
       // and chin the visible contour changes sides as the camera turns.
       float ear=profile.x;
       float nose=profile.y;
       float jaw=smoothstep(.61,.776,r.y);
       float edge=nose-.054*jaw;
       float near=smoothstep(.195,ear,r.x);
       float far=smoothstep(min(ear,edge-.117),edge,r.x);
       float dx=mix(profile.z,travel.x,near);
       float eye=(1.-smoothstep(.01,.11,abs(r.y-.47)));
       dx=mix(dx,mix(profile.w+eye*travel.w,travel.y,jaw),far);
       // Below the ear, the moving silhouette belongs to the jaw. The
       // foreground ear can travel in the opposite direction to this edge.
       float chin=smoothstep(.546,.718,r.y);
       dx=mix(dx,mix(profile.z,mandible.x,smoothstep(.341,.644,r.x)),chin);
       // The collar is stationary relative to the shoulders, not the ear.
       // Its leading edge changes direction as the camera passes the profile.
       float seam=mix(jacket.y,jacket.z,smoothstep(.81,.885,r.y));
       seam=mix(seam,jacket.w,smoothstep(.885,.951,r.y));
       float back=mix(jacket.x,0.,smoothstep(.79,.897,r.y));
       float cloth=mix(back,seam,smoothstep(.26,.565,r.x));
       float start=.65+.117*smoothstep(.47,.635,r.x);
       dx=mix(dx,cloth,smoothstep(start,start+.045,r.y));
       float dy=mix(travel.z,mandible.y,chin)*smoothstep(.23,.48,r.y)*(1.-smoothstep(.77,.824,r.y));
       vec2 shift=vec2(dx,dy);
       vec3 side=mix(angle(r-shift*phase,a),angle(r+shift*(1.-phase),a+1.),smoothstep(.15,.85,phase));
       float border=max(1.-smoothstep(.007,.029,r.x),smoothstep(.968,.995,r.x));
       side=mix(side,vec3(1.),border);
       float enter=smoothstep(.382,.435,progress+.015*(uv.y-.32));
       float sweep=smoothstep(.393,.421,progress+.046*(uv.x-.49));
       color=mix(color,side,mix(enter,sweep,smoothstep(.565,.675,uv.y)));
    }
    return color;
 }
 void main(){
    float t=progress;
    // Leave head and neck at their native ratio, with overscan for the suit
    // below the shoulder line when the camera pulls back.
    vec2 uv=coord;
    uv.y-=.15*smoothstep(.65,1.15,uv.y);
    if(t>.44&&(uv.x<.115||uv.x>.885)){gl_FragColor=vec4(0.);return;}
    // Keep the photographed clothes intact. Fade only the outer hairline.
    if(t<.145){
       vec3 photo=textureLod(front,uv,0.).rgb;
       float a=smoothstep(.005,.055,value(photo));
       float temple=(1.-smoothstep(.017,.096,abs(uv.x-.658)))*(1.-smoothstep(.13,.34,abs(uv.y-.24)));
       a=max(a,smoothstep(.48,.62,uv.y)*(1.-smoothstep(.085,.173,abs(uv.x-.51))));
       float field=illumination(coord);
       float fade=1.-smoothstep(.045,.145,t);
       float weight=temple*(.035+field*.38)*fade;
       // A broad key light crosses the brow and cheek. Keep the natural
       // contours, eyes, collar and dark fabric of the photograph intact.
       vec2 key=(uv-vec2(.451,.246))/vec2(.134,.24);
       float skin=smoothstep(.03,.17,photo.r-photo.b);
       float light=(1.-smoothstep(0.,1.,dot(key,key)))*skin*fade;
       float strength=clamp(.05-.043*look.x-.018*look.y,.0,.1);
       photo+=light*strength*(1.-photo)*vec3(1.,.95,.94);
       vec2 hole=abs(fract(coord*vec2(224.,149.333))-.5);
       float dotMask=1.-smoothstep(.13,.33,max(hole.x,hole.y));
       if(connect>.006 && connect<.994){
          vec2 cells=coord*vec2(118.,78.667);
          vec2 cell=(floor(cells)+.5)/vec2(118.,78.667);
          float phase=1.47*connect-.26;
          float crest=1.-cell.y*.72-(cell.x-.35)*.43+.035*cos(cell.x*16.);
          float distanceToWave=abs(crest-phase+.038*hash(floor(cells)));
          float wave=1.-smoothstep(.008,.137,distanceToWave);
          float hole=length(fract(cells)-.5);
          float ink=smoothstep(.61-.47*wave,.68-.47*wave,hole);
          vec3 cobalt=mix(vec3(.039,.263,.972),vec3(.24,.72,1.),hash(floor(cells))*.75);
          photo=mix(photo,cobalt,wave*mix(.17+.83*ink,.22,smoothstep(.56,.64,cell.y)));
       }
       vec4 portrait=vec4(max(vec3(0.),photo-(1.-a)),a)*(1.-dotMask*weight);
       if(reveal<1.){
          // Start in halftone on the face. The lapels come in cleanly.
          vec2 fine=coord*vec2(193.5,129.);
          vec2 tile=floor(fine);
          float shade=value(textureLod(front,(tile+.5)/vec2(193.5,129.),0.).rgb);
          float radius=.45*sqrt(shade);
          float dotInk=1.-smoothstep(radius-.055,radius+.055,length(fract(fine)-.5));
          float density=dotInk*smoothstep(.005,.23,shade)*(1.-smoothstep(.49,.59,uv.y))*.86;
          float feather=1.-smoothstep(.36,.54,uv.y);
          float sweep=uv.y*.62+uv.x*.26+.028*(hash(tile)-.5)*feather;
          float pass=1.45*reveal-.21-sweep;
          float glow=1.-smoothstep(0.,.16,abs(pass));
          vec3 ink=mix(vec3(.065,.148,.29),vec3(.085,.432,1.),glow);
          // Continue the silhouette below the jaw without screening the suit.
          float bodyShade=.34*a*smoothstep(.39,.61,uv.y)*(.55+.45*shade);
          vec4 printColor=vec4(ink*density,density)+vec4(vec3(.13,.20,.32),1.)*bodyShade*(1.-density);
          portrait=mix(printColor,portrait,smoothstep(-.16,.17,pass));
       }
       gl_FragColor=portrait;
       return;
    }
    vec2 grid=vec2(108.,72.);
    vec2 idx=floor(coord*grid);
    vec2 cell=(idx+.5)/grid;
    cell.y-=.15*smoothstep(.65,1.15,cell.y);
    float seed=hash(idx);
    // A diagonal ribbon goes from shoulder to temple and rolls off the jaw.
    float along=.84-cell.y*.67-(cell.x-.48)*.42+.084*sin(cell.x*8.+cell.y*4.);
    float begin=.205+along*.239+seed*.017;
    float finish=.437+along*.088+seed*.009;
    float pulse=smoothstep(begin,begin+.048,t)*(1.-smoothstep(finish,finish+.052,t));
    float dither=smoothstep(begin-.105,begin+.02,t)*(1.-smoothstep(finish+.013,finish+.097,t));
    float blur=smoothstep(.484,.663,t)*.0105;
    vec3 base=plate(uv);
    if(blur>.0001){
       vec3 smear=vec3(0.);
       for(int j=-3;j<=3;j++)smear+=plate(uv+vec2(1.,.18)*float(j)*blur/3.)*(4.-abs(float(j)));
       base=smear/16.;
    }
    float original=value(base);
    float a=smoothstep(.005,.055,original);
    // The white shirt belongs to the subject even against a white sweep.
    // Keep the reverse shot from showing through the center of the collar.
    float collar=smoothstep(.362,.412,uv.y)*(1.-smoothstep(.076,.143,abs(uv.x-.493)));
    a=max(a,collar);
    vec3 col=base;
    if(dither>.001){
       float tone=value(plate(cell));
       float detail=length(fract(coord*grid*3.)-.5);
       float ring=1.-smoothstep(.032,.088,abs(detail-.32));
       col=mix(base,mix(vec3(.92,.96,1.),base,.56+.32*ring),dither*.93*(1.-smoothstep(.55,.644,uv.y)));
       float radius=length(fract(coord*grid)-.5);
       float inside=smoothstep(.045,.22,tone);
       // Let the middle of the portrait show through. The high-energy
       // squares track the contour and sweep across the change of angle.
       float rim=0.;
       if(pulse>.001){
          vec2 stride=vec2(.019,.028);
          float nearWhite=min(value(plate(cell+vec2(stride.x,0.))),value(plate(cell-vec2(stride.x,0.))));
          nearWhite=min(nearWhite,min(value(plate(cell+vec2(0.,stride.y))),value(plate(cell-vec2(0.,stride.y)))));
          rim=1.-smoothstep(.012,.14,nearWhite);
       }
       float crest=1.-smoothstep(.012,.065,abs(t-begin-.041));
       float pivot=1.-smoothstep(.002,.046,abs(t-.416));
       float dose=pulse*min(1.,.125+.83*rim+.37*crest+.31*pivot);
       float suit=smoothstep(.557,.64,uv.y);
       dose*=mix(1.,rim,suit);
       float dots=mix(smoothstep(.59-dose*.46,.68-dose*.46,radius),.57,suit);
       vec3 blue=mix(vec3(.065,.33,.988),vec3(.299,.751,1.),.19*seed+.42*cell.y);
       float solid=dose*inside;
       col=mix(col,blue,solid*(.21+.79*dots));
       a=max(a,solid);
       // Delicate block fragments outside the silhouette.
       if(a<.04 && seed>.61){
         float edge=value(plate(cell+vec2(.013,.016)));
         float square=max(abs(fract(coord*grid).x-.5),abs(fract(coord*grid).y-.5));
         a=pulse*smoothstep(.06,.25,edge)*(1.-smoothstep(.33,.4,square));
         col=mix(vec3(1.),blue,a);
       }
    }
    // Follow the near shoulder with a traveling matte. The laptop and the
    // nearer collar replace this view without overlapping two silhouettes.
    float seam=.943-.89*smoothstep(.606,.734,t);
    float leave=smoothstep(seam-.059,seam+.059,uv.x+.18*(uv.y-.25));
    gl_FragColor=vec4(max(vec3(0.),col-(1.-a)),a)*(1.-leave);
 }`;

// The drifting light breaks glass detail into screen-aligned samples.
const glassFragment=`${lightShader}
 uniform sampler2D artwork,portraitMask;
 uniform vec2 resolution;
 uniform float opacity,front,pitch,product,shine,lean;
 varying vec2 vUv;
 float spot(vec2 p,vec2 center,vec2 size){
    vec2 v=(p-center)/size;
    return 1.-smoothstep(.16,1.,dot(v,v));
 }
 void main(){
    vec2 uv=gl_FrontFacing?vUv:vec2(1.-vUv.x,vUv.y);
    vec2 screen=vec2(gl_FragCoord.x/resolution.x,1.15-gl_FragCoord.y/resolution.y);
    vec2 dp=abs((uv-.5)*vec2(1.,.65625))-vec2(.446,.274125);
    float dist=min(max(dp.x,dp.y),0.)+length(max(dp,0.))-.054;
    float edge=max(.001,fwidth(dist)*.65);
    float windowMask=1.-smoothstep(-edge,edge,dist);
    vec2 delta=fract(gl_FragCoord.xy/pitch)-.5;
    vec2 quantized=uv-(dFdx(uv)*delta.x+dFdy(uv)*delta.y)*pitch;
    vec2 samplePoint=(floor(gl_FragCoord.xy/pitch)+.5)*pitch/resolution;
    samplePoint.y=1.15-samplePoint.y;
    float area=illumination(samplePoint);
    float eyes=spot(screen,vec2(.414,.309),vec2(.125,.104))*front;
    float face=spot(screen,vec2(.455,.374),vec2(.187,.294))*front;
    area*=(1.-.74*eyes)*(1.-product*.82);
    float blur=mix(-.38+(1.-front)*1.18+.68*area,-.49+(1.-front)*.56,product);
    vec4 ink=texture2D(artwork,uv,blur);
    vec4 blocks=texture2D(artwork,quantized,.58);
    ink=mix(ink,blocks,smoothstep(.26,.945,area)*.83);
    float hole=max(abs(delta.x),abs(delta.y));
    ink.rgb/=max(.001,ink.a);
    float radius=.025+area*.275;
    float holes=1.-smoothstep(radius-.086,radius+.086,hole);
    float melt=1.-holes*smoothstep(.05,.42,area)*.96;
    float reflection=.49+mix(.28*look.x+.12*look.y,lean,product);
    float gleam=pow(max(0.,1.-abs(.8*uv.x+.27*uv.y-reflection)*2.2),3.);
    // A single reflection passes over the glass as the card turns forward.
    float sweep=product*(1.-smoothstep(.01,.185,abs(uv.x+.32*uv.y-mix(-.2,1.52,shine))));
    vec3 glassColor=mix(vec3(.752,.826,.932),vec3(1.),.36+.41*gleam+.15*(1.-uv.y));
    float glassAlpha=mix(.92,.50,face)*(.99-.45*eyes);
    float rim=1.-smoothstep(.001,.007+edge,abs(dist));
    glassColor=mix(glassColor,vec3(1.),rim*.89);
    glassColor=mix(glassColor,vec3(1.),.78*sweep);
    float detail=ink.a*(1.-eyes*.64)*(1.-face*.08);
    float alpha=detail+glassAlpha*(1.-detail);
    vec3 color=mix(ink.rgb,vec3(1.),.21*sweep)*detail+glassColor*glassAlpha*(1.-detail);
    float shadow=.179*exp(-max(0.,dist)*36.)*(.42+.58*uv.y);
    vec4 outColor=mix(vec4(vec3(.055,.12,.235)*shadow,shadow),vec4(color,alpha),windowMask);
    // Wrap the outer edge around the shoulder first. Sorting the whole
    // rectangle across the portrait in one frame would make it pop.
    if(product>.5 && front>0. && front<1.){
       vec2 at=screen;
       at.y-=.15*smoothstep(.65,1.15,at.y);
       vec3 plate=textureLod(portraitMask,at,0.).rgb;
       float body=smoothstep(.005,.055,1.-dot(plate,vec3(.27,.62,.11)));
       float outside=screen.x<.5?1.-uv.x:uv.x;
       float wrap=smoothstep(.0,.52,front+.42*outside-.43);
       outColor*=1.-body*(1.-wrap);
    }
    gl_FragColor=outColor*opacity*melt;
 }`;

function addPanes(stage,cards,drawPanel,lighting,portraitMask){
 const plane=new T.PlaneGeometry(1.22,1.22);
 const resolution=new T.Vector2();
 const panes=cards.map(item=>{
   const texture=document.createElement('canvas');texture.width=512;texture.height=336;
   const art=new T.CanvasTexture(texture);
   art.flipY=false;art.premultiplyAlpha=true;art.minFilter=T.LinearMipmapLinearFilter;
   const uniforms={...lighting,portraitMask,artwork:{value:art},resolution:{value:resolution},pitch:{value:5},opacity:{value:0},front:{value:0},product:{value:item.product?1:0},shine:{value:0},lean:{value:0}};
   const material=new T.ShaderMaterial({
     uniforms,fragmentShader:glassFragment,depthWrite:false,depthTest:false,
     transparent:true,premultipliedAlpha:true,side:T.DoubleSide,forceSinglePass:true,
     vertexShader:'varying vec2 vUv;void main(){vUv=(vec2(uv.x,1.-uv.y)-.5)*1.22+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
   });
   const mesh=new T.Mesh(plane,material);
   stage.add(mesh);
   return {mesh,item,texture,art,uniforms};
 });
 let lang='';
 // Prepare the glass textures a few at a time while the loader is visible.
 // Hidden panes are skipped by Three's normal first render.
 async function prepare(renderer){
    await document.fonts.ready;
    const initialLanguage=document.documentElement.lang;
    for(let i=0;i<panes.length;i++){
       if(i%3===0)await new Promise(resolve=>requestAnimationFrame(resolve));
       const {texture,item,art}=panes[i];
       drawPanel(texture,item);
       art.needsUpdate=true;
       renderer.initTexture(art);
    }
    lang=initialLanguage;
 }
 function update(w,approach){
   resolution.set(w,w*2/3);
   const langNow=document.documentElement.lang;
   for(const {mesh,item,texture,art,uniforms} of panes){
      if(lang!==langNow){drawPanel(texture,item);art.needsUpdate=true}
      const {x,y,depth,size,yaw,pitch,tilt,front,opacity}=item;
      mesh.visible=(item.product||approach<.84)&&opacity>.001;
      if(!mesh.visible)continue;
      const unit=1-depth/1.18;
      mesh.position.set((x-.5)*unit,(.5-y)*unit*2/3,depth);
      mesh.rotation.set(pitch,yaw,-tilt,'ZXY');
      mesh.scale.set(size,size*.65625,1);
      mesh.renderOrder=item.product&&front>0?1+depth:depth;
      uniforms.opacity.value=opacity;
      uniforms.front.value=front;
      uniforms.shine.value=item.shine??0;
      if(item.product)uniforms.lean.value=.72*item.leanX+.42*item.leanY;
      uniforms.pitch.value=Math.max(5,w/224);
   }
   lang=langNow;
 }
 return {update,prepare};
}

// Two polished orbital bands gather where the app cards disappear.
// They share the portrait camera, so drag, resize and reverse use one pose.
function addMark(stage){
 const group=new T.Group();
 const material=new T.ShaderMaterial({
   uniforms:{fade:{value:0}},transparent:true,
   vertexShader:`
    varying vec3 n,v;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      n=normalize(normalMatrix*normal);v=-eye.xyz;
      gl_Position=projectionMatrix*eye;
    }`,
   fragmentShader:`
    varying vec3 n,v;
    uniform float fade;
    void main(){
      vec3 N=normalize(n),V=normalize(v),r=reflect(-V,N);
      float top=.5+.5*dot(N,normalize(vec3(-.25,.82,.35)));
      float rim=pow(1.-max(0.,dot(N,V)),2.);
      float bar=pow(1.-abs(dot(r,normalize(vec3(.4,.95,.18)))),15.);
      vec3 base=mix(vec3(.014,.12,.59),vec3(.096,.54,1.),top);
      base+=vec3(.02,.27,.41)*pow(max(0.,-r.y),5.);
      base=mix(base,vec3(.82,.97,1.),.73*rim+.31*bar);
      base+=.87*pow(max(0.,dot(r,normalize(vec3(-.55,.7,.38)))),13.);
      gl_FragColor=vec4(base,fade);
    }`
 });
 const core=new T.Mesh(new T.SphereGeometry(.185,36,24),material);
 group.add(core);
 for(const side of [-1,1]){
   const loop=Array.from({length:80},(_,i)=>{
      const a=Math.PI*i/40;
      return new T.Vector3(Math.cos(a),Math.sin(a)*.36,Math.sin(a)*.34);
   });
   const path=new T.CatmullRomCurve3(loop,true);
   const band=new T.Mesh(new T.TubeGeometry(path,128,.068,20,true),material);
   band.rotation.z=side*Math.PI/4;
   group.add(band);
 }
 group.renderOrder=2;
 stage.add(group);
 return function update(amount,time,small,span){
   group.visible=amount>.001;
   if(!group.visible)return;
   material.uniforms.fade.value=amount;
   const t=time*.001;
   const fit=Math.min(1,innerWidth/(span*1.39));
   group.position.set(small?-.156:-.098*fit,(small?.009:-.099)+.003*Math.sin(t*1.15),.238);
   group.scale.setScalar((small?.029:.043*fit)*(.37+amount*.63));
   group.rotation.set(.15*Math.sin(t*.9),.26*Math.cos(t*.83)+(1-amount)*2.7,.088*Math.sin(t*.61));
 };
}

export async function makeFigure(canvas,image,cards,drawPanel,field){
 const reverse=new Image();
 reverse.src=new URL('./turn-sequence.webp',import.meta.url).href;
 await Promise.all([image.decode(),reverse.decode()]);
 const gl=new T.WebGLRenderer({canvas,alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});
 const stage=new T.Scene(),camera=new T.PerspectiveCamera(360/Math.PI*Math.atan(1/3/1.18),1.5,.1,4);
 camera.position.z=1.18;
 camera.setViewOffset(1500,1000,0,0,1500,1150);
 const lightTexture=new T.DataTexture(field.mask,field.w,field.h,T.RedFormat);
 lightTexture.minFilter=lightTexture.magFilter=T.LinearFilter;
 const lighting={lightMapField:{value:lightTexture},bounds:{value:field.bounds},look:{value:field.mouse}};
 let lastLight=-1;
 const updateMark=addMark(stage);
 const map=img=>{
    const texture=new T.Texture(img);
    texture.flipY=false;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;texture.needsUpdate=true;
    gl.initTexture(texture);
    return {value:texture};
 };
 // Measured image coordinates on the 512px plates, in camera order.
 // Ear, nose, rear edge, chin, eye line, brow, back of collar,
 // then jacket at y=410, 450 and 480, jaw at y=375 and chin height.
 const views=[
    [167,375,114,326,248,396,120,311,336,398,359,408],
    [194,403,106,343,245,403,106,301,297,330,367,402],
    [245,421,104,358,238,400, 99,299,287,298,382,397],
    [311,410,106,353,234,416,101,309,300,310,379,392],
    [352,396,121,344,231,393,108,311,322,363,361,386],
    [391,390,118,343,230,391,120,347,389,458,339,381]
 ];
 const uniforms={...lighting,profile:{value:new T.Vector4()},travel:{value:new T.Vector4()},jacket:{value:new T.Vector4()},mandible:{value:new T.Vector2()},front:map(image),turn:map(reverse),reveal:{value:1},progress:{value:0},connect:{value:0}};
 const panes=addPanes(stage,cards,drawPanel,lighting,uniforms.front);
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms,fragmentShader,depthWrite:false,depthTest:false,transparent:true,premultipliedAlpha:true,
   vertexShader:'varying vec2 coord; void main(){coord=vec2(uv.x,(1.-uv.y)*1.15);gl_Position=vec4(position,1.);}'
 }));
 quad.frustumCulled=false;stage.add(quad);gl.setClearColor(0xffffff,0);
 let last=-1,available=true;
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();available=false;canvas.parentNode.classList.remove("has-gl");image.style.opacity=1;canvas.style.opacity=0});
 canvas.addEventListener('webglcontextrestored',()=>{available=true;last=-1;render(0)});
 function render(p,width=innerWidth,ratio=devicePixelRatio,approach=0,time=0,small=false){
    if(!available)return false;
    const frame=p<.045?0:p;
    const w=Math.min(1536,Math.max(768,Math.ceil(width*ratio/3)*3));
    if(last===frame&&frame>=.665&&canvas.width===w)return true;
    if(canvas.width!==w)gl.setSize(w,Math.round(w*23/30),false);
    const f=Math.max(0,Math.min(5,(p-.425)*22.6));
    const i=Math.min(Math.floor(f),views.length-2),a=views[i],b=views[i+1];
    const change=k=>(b[k]-a[k])/512;
    const at=k=>a[k]/512+(f-i)*change(k);
    uniforms.profile.value.set(at(0),at(1),change(2),change(1));
    uniforms.travel.value.set(change(0),change(3),change(4),change(5)-change(1));
    uniforms.jacket.value.set(change(6),change(7),change(8),change(9));
    uniforms.mandible.value.set(change(10),change(11));
    uniforms.connect.value=approach;
    uniforms.reveal.value=field.reveal;
    if(lastLight!==field.version){lightTexture.needsUpdate=true;lastLight=field.version}
    panes.update(w,approach);
    const amount=T.MathUtils.smoothstep(approach,.31,.91)*(1-T.MathUtils.smoothstep(p,.018,.251));
    updateMark(amount,time,small,width);
    last=frame;uniforms.progress.value=frame;gl.render(stage,camera);
    canvas.parentNode.classList.add('has-gl');
    canvas.style.opacity=1;image.style.opacity=0;return true;
 }
 // Include the orbit and glass programs even while their meshes are hidden.
 // A first frame at the display resolution also allocates the drawing buffer.
 await Promise.all([gl.compileAsync(stage,camera),panes.prepare(gl)]);
 render(0,canvas.parentElement.offsetWidth||innerWidth,Math.min(devicePixelRatio,1.6));
 return render;
}
