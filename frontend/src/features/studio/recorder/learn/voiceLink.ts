import { request } from '../flow'
import { LiveAudio } from './liveAudio'

export type MicPhase='off'|'opening'|'connecting'|'listening'|'speech'|'thinking'|'talking'|'finishing'
export type VoiceError='permission'|'failed'|'busy'|'incomplete'|'unsupported'
export type VoiceEvent=
  | {type:'state';phase:MicPhase}
  | {type:'ready';model:string}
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
      if(ws.bufferedAmount>96000){this.close('failed');return}
      ws.send(data instanceof ArrayBuffer?data:JSON.stringify(data))
    }
  }
  context(revision:number,value:string){
    this.send({type:'context',revision,...JSON.parse(value)})
  }

  async start(locale:string,source:string){
    const {signal}=this.task
    try {
      this.device=new LiveAudio()
      await this.device.open(()=>this.close('failed'))
      if(signal.aborted)return
      this.status('connecting')
      this.limit(16000)
      const {ticket}=await request<{ticket:string}>('learn/voice-ticket',{locale,source,consent:true},signal)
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
      if(this.phase==='finishing'||!this.item)return
      this.status('talking')
      this.generating=true
      device.play(this.item,data,()=>{
        if(!this.generating&&this.phase==='talking')this.status('listening')
      })
      return
    }
    const event:Incoming=JSON.parse(data)
    if(this.phase==='finishing'&&event.type!=='heard')return
    switch(event.type){
      case 'ready':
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
    this.status('finishing')
    this.limit(4200)
    this.send({type:'finish'})
  }

  close(error?:VoiceError){
    if(this.task.signal.aborted)return
    this.task.abort()
    window.clearTimeout(this.timeout)
    this.device?.close()
    this.socket?.close()
    this.notify({type:'closed',error})
  }
}
