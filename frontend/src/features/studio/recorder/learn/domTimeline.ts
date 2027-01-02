// Optional observation only. A browser-agent recording and its saved steps never enter this channel.
const kinds=['click','fill','check','select'] as const
const controls=['button','field','checkbox','option','table','column','operator','value','order',
  'apply','undo','filter','compute','group','sort','take','unique','join','select'] as const
type Detail={field:string;value:string;table?:string;column?:string;step?:number;cell?:string}
export type DomSample={type:'dom';seq:number;ms:number;kind:typeof kinds[number];control:typeof controls[number];detail?:Detail}
export type DomStatus='off'|'available'|'connected'|'values'|'lost'|'limit'
type TabTrack=MediaStreamTrack & {getCaptureHandle?:()=>{handle?:string}|null}
type Signal={kind:unknown;control:unknown;at:unknown;detail?:unknown}
const limit=80
const fields=['threshold','operand','limit','amount','quantity','reference','cell','formula','column',
  'table','comparison','operator','order','team','status','urgent','enabled','selected']

// Only the small, negotiated envelope may cross the application socket. The server checks
// the exact grammar and graph membership independently of the extension.
function checkedDetail(data:unknown):Detail|undefined{
  if(!data||typeof data!=='object'||Object.keys(data).some(k=>!['field','value','table','column','step','cell'].includes(k)))return
  const {field,value,table,column,step,cell}=data as Detail
  if(!fields.includes(field)||typeof value!=='string'||value.length>64||
    !/^[a-zA-Z0-9$.,:()=<>!*+/-]+$/.test(value)||/\d{9}|:\/\/|password|secret|token|otp|bearer/i.test(value))return
  const detail:Detail={field,value}
  if(cell!==undefined){
    if(typeof cell!=='string'||!/^[A-P](100|[1-9]\d?)$/.test(cell))return
    detail.cell=cell
  }
  if(table!==undefined||column!==undefined||step!==undefined){
    if(typeof table!=='string'||typeof column!=='string'||typeof step!=='number'||!Number.isInteger(step)||
      step<0||step>9||!/^[a-z]{1,16}$/.test(table)||!/^[a-zA-Z]{1,24}$/.test(column))return
    Object.assign(detail,{table,column,step})
  }
  return detail
}

// The event's page and Studio have different performance.timeOrigin values. Subtract the
// cross-document delivery delay before placing the event on the pause-aware capture clock.
export function domSample(signal:Signal,seq:number,now:number,absoluteNow:number,values=false):DomSample|undefined{
  const {kind,control,at}=signal
  if(typeof at!=='number'||!Number.isFinite(at)||seq<1||seq>limit||
    !kinds.some(v=>v===kind)||!controls.some(v=>v===control))return
  const lag=absoluteNow-at
  if(lag < -100||lag>5000)return
  const ms=Math.round(now-Math.max(0,lag))
  if(ms<0||ms>120500)return
  const detail=values&&kind!=='click'?checkedDetail(signal.detail):undefined
  return {type:'dom',seq,ms,kind:kind as DomSample['kind'],control:control as DomSample['control'],
    ...(detail?{detail}:{})}
}

function handleOf(track:TabTrack){
  try{
    if(track.readyState!=='live'||track.muted||track.getSettings().displaySurface!=='browser')return ''
    const value=track.getCaptureHandle?.()?.handle
    return value&&/^atoms-live-[a-f0-9-]{36}$/.test(value)?value:''
  }catch{return ''}
}

export function watchLiveDom(track:TabTrack,recordingMs:()=>number,deliver:(sample:DomSample)=>boolean,
  report:(status:DomStatus)=>void,values=false){
  if(!track.getCaptureHandle||track.getSettings().displaySurface!=='browser')return
  const id=crypto.randomUUID()
  const cancel=new AbortController()
  const options={signal:cancel.signal}
  let matched='',seq=0,last=-1,shareValues=false,paused=false
  const post=(type:string,handle='')=>{
    window.postMessage({channel:'atoms.live.web.1',id,type,handle,values},location.origin)
  }
  function stop(){
    if(cancel.signal.aborted)return
    cancel.abort()
    matched=''
    post('stop')
  }
  function changed(){
    const current=paused?'':handleOf(track)
    if(matched&&matched===current)return
    if(matched)report('lost')
    matched=''
    post('match',current)
  }
  function receive(event:MessageEvent){
    const msg=event.data
    if(event.source!==window||event.origin!==location.origin||msg?.channel!=='atoms.live.extension.1'||
       msg.id!==id||cancel.signal.aborted)return
    if(msg.type==='ready'){report('available');changed();return}
    if(msg.type==='closed'){report('lost');stop();return}
    if(msg.type==='detached'){matched='';if(!paused)report('lost');return}
    if(paused)return
    // Never infer the source from the active tab, page title, or a previously seen token.
    const current=handleOf(track)
    if(!current||msg.handle!==current)return
    if(msg.type==='linked'){
      matched=current
      shareValues=values&&msg.values===true
      report(shareValues?'values':'connected')
      return
    }
    if(msg.type!=='action'||matched!==current)return
    const sample=domSample(msg,seq+1,recordingMs(),performance.timeOrigin+performance.now(),shareValues)
    if(!sample||sample.ms<last||!deliver(sample))return
    last=sample.ms
    if(++seq===limit){report('limit');stop()}
  }
  window.addEventListener('message',receive,options)
  window.addEventListener('pagehide',stop,options)
  track.addEventListener('capturehandlechange',changed,options)
  track.addEventListener('ended',stop,options)
  track.addEventListener('mute',stop,options)
  post('watch')
  return {stop,pause(value:boolean){
    if(cancel.signal.aborted||paused===value)return
    paused=value
    if(paused){matched='';post('match')}
    else changed()
  }}
}
