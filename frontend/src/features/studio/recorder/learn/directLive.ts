import { request } from '../flow'
import { shutdown } from './media'
import { LiveChecks } from './liveChecks'
import { shareable, type Sample, type Surface } from './screenSampler'
import type { MicPhase, VoiceError, VoiceEvent } from './voiceLink'

type Speaker='assistant'|'user'
type Fragment={delta:string;start_ms:number;end_ms:number}

export function directSupported(){
  return typeof RTCPeerConnection==='function'&&typeof RTCRtpSender==='function'&&
    !!RTCRtpSender.getCapabilities?.('video')?.codecs.some(codec=>codec.mimeType.toLowerCase()==='video/h264')
}

// The final punctuation for one speaker can arrive after the other starts.
export class DirectCaptions {
  private lines=new Map<Speaker,{id:string;text:string;end:number}>()
  append(speaker:Speaker,event:Fragment){
    const {delta,start_ms,end_ms}=event
    let line=this.lines.get(speaker)
    if(!delta)return
    const punctuation=/^[\s.,:;!?…]+$/u.test(delta)
    if(!line||(!punctuation&&start_ms-line.end>1250)){
      if(punctuation)return
      line={id:crypto.randomUUID(),text:'',end:end_ms}
    }
    line.text=(line.text+delta).slice(0,1200)
    line.end=end_ms
    this.lines.set(speaker,line)
    return {type:'words' as const,id:line.id,speaker,text:line.text}
  }
}

export async function gather(pc:RTCPeerConnection,signal:AbortSignal){
  await pc.setLocalDescription(await pc.createOffer())
  if(pc.iceGatheringState==='complete')return
  await new Promise<void>((resolve,reject)=>{
    const done=(error?:Error)=>{
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange',check)
      signal.removeEventListener('abort',cancel)
      if(error)reject(error)
      else resolve()
    }
    const check=()=>{if(pc.iceGatheringState==='complete')done()}
    const cancel=()=>done(Error('Cancelled'))
    const timer=window.setTimeout(()=>done(Error('ICE timeout')),8000)
    pc.addEventListener('icegatheringstatechange',check)
    signal.addEventListener('abort',cancel)
    if(signal.aborted)cancel()
    else check()
  })
}

// Direct sessions only negotiate SDP. Hybrid sessions also carry selected JPEGs and short captions.
export class DirectLive {
  private task=new AbortController()
  private mic?:MediaStream
  private display?:MediaStreamTrack
  private pc?:RTCPeerConnection
  private video?:RTCRtpTransceiver
  private events?:RTCDataChannel
  private ws?:WebSocket
  private audio?:AudioContext
  private sink?:HTMLAudioElement
  private timer?:number
  private quiet?:number
  private captions=new DirectCaptions()
  private checks?:LiveChecks
  private started=false
  private finishing=false
  private notify:(event:VoiceEvent)=>void
  private get aborted(){return this.task.signal.aborted}

  constructor(notify:(event:VoiceEvent)=>void){this.notify=notify}

  private state(phase:MicPhase){this.notify({type:'state',phase})}

  private limit(ms:number,reason:VoiceError){
    clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>this.close(reason),ms)
  }

  private async receive(data:string){
    if(this.aborted)return
    const event=JSON.parse(data)
    if(event.type==='session.closed'){
      if(this.ws?.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify({type:'finish'}))
      this.close(this.finishing?undefined:'rtc')
    }else if(event.type==='error'){
      if(!this.finishing)this.close('rtc')
    }else if(event.type==='session.started'&&!this.finishing){
      if(!this.display||this.display.readyState!=='live'||this.video?.currentDirection!=='sendonly'){
        this.close('rtc');return
      }
      await this.video.sender.replaceTrack(this.display)
      if(this.aborted||this.finishing)return
      this.started=true
      this.limit(120000,'incomplete')
      this.state('listening')
      this.notify({type:'ready',model:'gpt-live-1.2',direct:true,observer:this.checks?'Screen analysis':undefined})
    }else if(event.type==='session.input_transcript.delta'||event.type==='session.output_transcript.delta'){
      const user=event.type==='session.input_transcript.delta'
      const words=this.captions.append(user?'user':'assistant',event)
      if(!words)return
      if(!this.finishing){
        this.state(user?'speech':'talking')
        clearTimeout(this.quiet)
        this.quiet=window.setTimeout(()=>this.state('listening'),1150)
      }
      // Register the question before a synchronous correction can arrive for this word.
      this.notify(words)
      this.checks?.transcript(words)
    }
  }

  private playback(track:MediaStreamTrack){
    if(this.aborted||this.finishing||track.kind!=='audio'||!this.audio)return
    const remote=new MediaStream([track])
    // Keep the remote track playing in Chromium. Only the Web Audio path is audible.
    const sink=this.sink=new Audio()
    sink.muted=true
    sink.srcObject=remote
    void sink.play().catch(()=>{})
    this.audio.createMediaStreamSource(remote).connect(this.audio.destination)
  }

  image(frame:Sample){
    const ws=this.ws
    if(!this.checks||!this.started||this.aborted||this.finishing||
        ws?.readyState!==WebSocket.OPEN||ws.bufferedAmount>24000)return false
    ws.send(JSON.stringify(frame))
    this.checks.frame(frame.seq)
    return true
  }

  async start(locale:string,stream:MediaStream,surface:Surface,hybrid=false){
    if(!directSupported()){this.close('codec');return}
    const {signal}=this.task
    try {
      const source=stream.getVideoTracks()[0]
      if(!source||shareable(stream)!==surface)throw Error('Surface unavailable')
      const display=this.display=source.clone()
      display.contentHint='detail'
      const lost=()=>this.close('rtc')
      const ended=()=>this.finish()
      display.onended=ended
      display.onmute=()=>{if(!this.finishing)lost()}
      source.addEventListener('ended',ended,{signal})
      const audio=this.audio=new AudioContext({latencyHint:'interactive'})
      await audio.resume()
      if(this.aborted)return
      const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,
        noiseSuppression:true,autoGainControl:true},video:false})
      if(this.aborted){shutdown(mic);return}
      this.mic=mic
      const track=mic.getAudioTracks()[0]
      if(!track||track.readyState!=='live'||shareable(stream)!==surface)throw Error('No media')
      track.onended=lost
      this.state('connecting')
      this.limit(29000,'rtc')
      const pc=this.pc=new RTCPeerConnection()
      pc.onconnectionstatechange=()=>{
        if(!this.aborted&&!this.finishing&&['failed','disconnected','closed'].includes(pc.connectionState))lost()
      }
      pc.ontrack=e=>this.playback(e.track)
      pc.addTrack(track,mic)
      this.video=pc.addTransceiver('video',{direction:'sendonly'})
      const channel=this.events=pc.createDataChannel('oai-events')
      if(hybrid)this.checks=new LiveChecks(locale,(kind,content)=>{
        if(this.finishing||this.aborted||channel.readyState!=='open')return
        channel.send(JSON.stringify({type:'session.'+kind+'.append',delegation_id:null,
          event_id:crypto.randomUUID(),content}))
      },data=>{
        if(!this.finishing&&!this.aborted&&this.ws?.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify(data))
      },this.notify)
      channel.onmessage=e=>void this.receive(e.data).catch(lost)
      channel.onclose=()=>{if(!this.aborted&&!this.finishing)lost()}
      await gather(pc,signal)
      if(this.aborted)return
      const sdp=pc.localDescription?.sdp
      if(!sdp||!sdp.includes('H264/90000')){this.close('codec');return}
      const {ticket}=await request<{ticket:string}>('learn/voice-ticket',{
        locale,source:'tab',consent:true,screen:true,surface,transport:hybrid?'hybrid':'webrtc',
      },signal)
      if(this.aborted)return
      const url=new URL('/api/pa/learn/realtime',location.href)
      url.protocol=location.protocol==='https:'?'wss:':'ws:'
      const ws=this.ws=new WebSocket(url)
      ws.onopen=()=>{
        if(this.aborted)return
        ws.send(JSON.stringify({ticket}))
        ws.send(JSON.stringify({type:'offer',sdp}))
      }
      ws.onmessage=e=>{
        if(this.aborted)return
        try{
          const reply=JSON.parse(e.data)
          if(this.finishing)return
          if(this.checks&&this.started){
            if(reply.type==='observation'){this.checks.receive(reply);return}
            if(reply.type==='vision_error'){this.notify(reply);return}
          }
          if(reply.type!=='answer'||typeof reply.sdp!=='string')throw Error('Answer expected')
          void pc.setRemoteDescription({type:'answer',sdp:reply.sdp}).catch(lost)
        }catch{lost()}
      }
      ws.onclose=e=>this.close(e.code===4429?'busy':'rtc')
      ws.onerror=lost
    }catch(e){
      this.close((e as Error).name==='NotAllowedError'?'permission':(e as Error).message==='429'?'busy':'rtc')
    }
  }

  private stopMedia(){
    clearTimeout(this.quiet)
    this.checks?.stop()
    this.checks=undefined
    shutdown(this.mic)
    this.display?.stop()
    void this.video?.sender.replaceTrack(null).catch(()=>{})
    this.mic=undefined
    this.display=undefined
    if(this.sink)this.sink.srcObject=null
    void this.audio?.close().catch(()=>{})
    this.audio=undefined
  }

  finish(){
    if(this.aborted||this.finishing)return
    this.finishing=true
    this.stopMedia()
    if(!this.started||this.events?.readyState!=='open'){this.close();return}
    this.state('finishing')
    this.limit(4000,'incomplete')
    try{this.events.send(JSON.stringify({type:'session.close'}))}
    catch{this.close('incomplete')}
  }

  close(error?:VoiceError){
    if(this.aborted)return
    this.task.abort()
    clearTimeout(this.timer)
    this.stopMedia()
    this.pc?.close()
    this.video=undefined
    this.ws?.close()
    this.notify({type:'closed',error})
  }
}
