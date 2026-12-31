import type { Program } from './contracts'
import { request } from '../flow'
import { LiveAudio } from './liveAudio'
import type { Sample, Surface } from './screenSampler'

export type Observation={type:'observation';seq:number;ms:number;table:string;skill:string;text:string;question:string
  issue?:string;value?:string;draft?:Program|null;complete?:boolean;correction?:string}

export type MicPhase='off'|'opening'|'connecting'|'listening'|'speech'|'thinking'|'talking'|'finishing'
export type VoiceError='permission'|'failed'|'busy'|'incomplete'|'unsupported'|'rtc'|'codec'
export type VoiceEvent=
  | {type:'state';phase:MicPhase}
  | {type:'ready';model:string;observer?:string;direct?:boolean}
  | Observation
  | {type:'correction';text:string;seq:number}
  | {type:'vision_error';seq:number}
  | {type:'words';id:string;speaker:'assistant'|'user';text:string}
  | {type:'choice';operator:string;revision:number}
  | {type:'speech'|'cut'|'audio';id:string}
  | {type:'heard'|'caption';id:string;text:string}
  | {type:'closed';error?:VoiceError}
type Incoming=VoiceEvent|{type:'end'|'thinking'}

// Each opt-in owns its device, timer, connection and playback. There is no automatic reconnect.
export class VoiceLink {
  private device?:LiveAudio
  private socket?:WebSocket
  private task=new AbortController()
  private timeout?:number
  private phase:MicPhase='opening'
  private item=''
  private generating=false
  private duplex=false
  private frames=false
  private quiet?:number
  private notify:(event:VoiceEvent)=>void

  constructor(notify:(event:VoiceEvent)=>void){this.notify=notify}

  private status(phase:MicPhase){
    if(this.phase===phase)return
    this.phase=phase
    this.notify({type:'state',phase})
  }
  private limit(ms:number){
    window.clearTimeout(this.timeout)
    this.timeout=window.setTimeout(()=>this.close(this.phase==='finishing'?'incomplete':'failed'),ms)
  }
  private send(data:object){
    const ws=this.socket
    if(ws?.readyState===WebSocket.OPEN){
      if(ws.bufferedAmount>(this.duplex?480000:96000)){this.close('failed');return}
      ws.send(data instanceof ArrayBuffer?data:JSON.stringify(data))
    }
  }
  context(revision:number,value:string){
    this.send({type:'context',revision,...JSON.parse(value)})
  }

  image(frame:Sample){
    if(!this.frames||this.phase==='finishing'||this.socket?.readyState!==WebSocket.OPEN||
      this.socket.bufferedAmount>24000)return false
    this.send(frame)
    return true
  }

  async start(locale:string,source:string,surface?:Surface,purpose:'recorder'|'query'='recorder'){
    const {signal}=this.task
    try {
      this.device=new LiveAudio()
      await this.device.open(()=>this.close('failed'))
      if(signal.aborted)return
      this.status('connecting')
      this.limit(16000)
      const {ticket}=await request<{ticket:string}>('learn/voice-ticket',{
        locale,source,consent:true,...(purpose==='query'?{purpose}:{}),...(surface?{screen:true,surface}:{}),
      },signal)
      if(signal.aborted)return
      const url=new URL('/api/pa/learn/realtime',location.href)
      url.protocol=location.protocol==='https:'?'wss:':'ws:'
      const ws=this.socket=new WebSocket(url)
      ws.binaryType='arraybuffer'
      ws.onopen=()=>this.send({ticket})
      ws.onmessage=({data})=>{
        if(signal.aborted)return
        try {this.receive(data)}
        catch {this.close('failed')}
      }
      ws.onerror=()=>this.close('failed')
      ws.onclose=({code})=>this.close(code===1000&&this.phase==='finishing'?undefined:
        code===4429?'busy':'failed')
    } catch(error) {
      if(!signal.aborted)this.close((error as Error).name==='NotAllowedError'?'permission':
        (error as Error).message==='429'?'busy':'failed')
    }
  }

  private receive(data:string|ArrayBuffer){
    const device=this.device!
    if(data instanceof ArrayBuffer){
      if(this.phase==='finishing')return
      // Live streams a continuous PCM timeline, including silence. Captions indicate the active speaker.
      if(this.duplex){device.play('live',data,()=>{});return}
      if(!this.item)return
      this.status('talking')
      this.generating=true
      device.play(this.item,data,()=>{
        if(!this.generating&&this.phase==='talking')this.status('listening')
      })
      return
    }
    const event:Incoming=JSON.parse(data)
    if(this.phase==='finishing'&&event.type!=='heard'&&event.type!=='words')return
    switch(event.type){
      case 'words':
        if(this.phase!=='finishing'){
          this.status(event.speaker==='user'?'speech':'talking')
          window.clearTimeout(this.quiet)
          this.quiet=window.setTimeout(()=>this.status('listening'),1150)
        }
        this.notify(event)
        break
      case 'observation':case 'vision_error':this.notify(event);break
      case 'ready':
        this.frames=!!event.observer
        this.duplex=this.frames&&!event.model.startsWith('qwen')
        this.limit(125000)
        this.status('listening')
        device.listen(pcm=>this.send(pcm))
        this.notify(event)
        break
      case 'speech':
        this.item=''
        this.generating=false
        for(const cut of device.interrupt()){
          this.send(cut)
          this.notify({type:'cut',id:cut.id})
        }
        this.status('speech')
        this.notify(event)
        break
      case 'thinking':this.status('thinking');break
      case 'audio':this.item=event.id;break
      case 'end':
        this.generating=false
        if(!device.playing&&this.phase!=='speech')this.status('listening')
        break
      case 'choice':case 'heard':case 'caption':this.notify(event);break
    }
  }

  finish(){
    if(this.phase==='finishing'||this.task.signal.aborted)return
    if(this.socket?.readyState!==WebSocket.OPEN||this.phase==='connecting'){this.close();return}
    // Stop the physical mic and speakers now. Only already captured captions may still arrive.
    this.device?.close()
    window.clearTimeout(this.quiet)
    this.status('finishing')
    this.limit(4200)
    this.send({type:'finish'})
  }

  close(error?:VoiceError){
    if(this.task.signal.aborted)return
    this.task.abort()
    window.clearTimeout(this.quiet)
    window.clearTimeout(this.timeout)
    this.device?.close()
    this.socket?.close()
    this.notify({type:'closed',error})
  }
}
