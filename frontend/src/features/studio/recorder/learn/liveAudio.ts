import workletUrl from './microphone-worklet.js?no-inline&url'
import { shutdown } from './media'

const RATE=24000
export const supportsDialogue=()=>typeof navigator.mediaDevices?.getUserMedia==='function'
  && typeof AudioWorkletNode==='function' && typeof AudioContext==='function' && typeof WebSocket==='function'

// Keep the input and playback on one clock. The monitor branch carries silence.
export class LiveAudio {
  private audio=new AudioContext({sampleRate:RATE})
  private stream?:MediaStream
  private input?:AudioWorkletNode
  private closed=false
  private next=0
  private queue=new Map<AudioBufferSourceNode,{id:string;at:number;length:number}>()
  private played=new Map<string,number>()

  async open(fail:()=>void){
    const audio=this.audio
    await Promise.all([audio.resume(),audio.audioWorklet.addModule(workletUrl)])
    if(this.closed)return
    if(audio.sampleRate!==RATE||audio.state!=='running')throw Error('UNSUPPORTED_AUDIO')
    const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,
      noiseSuppression:true,autoGainControl:true},video:false})
    if(this.closed){shutdown(mic);return}
    this.stream=mic
    const track=mic.getAudioTracks()[0]
    if(!track||track.readyState!=='live')throw Error('NO_MIC')
    track.onended=fail
    this.input=new AudioWorkletNode(audio,'atoms-microphone',{channelCount:1,channelCountMode:'explicit'})
    this.input.onprocessorerror=fail
  }

  listen(send:(pcm:ArrayBuffer)=>void){
    const input=this.input
    if(!input||this.closed||!this.stream)return
    // The static worklet emits 128 sample blocks. Batch about 64 ms per WebSocket message.
    let batch=new Int16Array(1536),offset=0
    input.port.onmessage=({data}:{data:ArrayBuffer})=>{
      if(this.closed)return
      const samples=new Int16Array(data)
      for(let i=0;i<samples.length;){
        const count=Math.min(batch.length-offset,samples.length-i)
        batch.set(samples.subarray(i,i+count),offset)
        offset+=count
        i+=count
        if(offset===batch.length){send(batch.buffer);batch=new Int16Array(1536);offset=0}
      }
    }
    // Do not queue audio in the worklet port while negotiating a connection or reading the graph.
    this.audio.createMediaStreamSource(this.stream).connect(input)
    input.connect(this.audio.destination)
  }

  get playing(){return this.queue.size>0}

  play(id:string,bytes:ArrayBuffer,drained:()=>void){
    if(this.closed||!bytes.byteLength)return
    const pcm=new Int16Array(bytes)
    const buffer=this.audio.createBuffer(1,pcm.length,RATE)
    const channel=buffer.getChannelData(0)
    for(let i=0;i<pcm.length;i++)channel[i]=pcm[i]/32768
    const node=this.audio.createBufferSource()
    node.buffer=buffer
    node.connect(this.audio.destination)
    const at=Math.max(this.audio.currentTime+.022,this.next)
    this.next=at+buffer.duration
    this.queue.set(node,{id,at,length:buffer.duration})
    node.onended=()=>{
      if(!this.queue.delete(node))return
      node.disconnect()
      this.played.set(id,(this.played.get(id)??0)+buffer.duration)
      if(!this.playing)drained()
    }
    node.start(at)
  }

  interrupt(){
    const cuts=new Map<string,number>()
    const now=this.audio.currentTime
    for(const [node,{id,at,length}] of this.queue){
      const seconds=(cuts.get(id)??this.played.get(id)??0)+Math.max(0,Math.min(now-at,length))
      cuts.set(id,seconds)
      node.onended=null
      node.stop()
      node.disconnect()
    }
    this.queue.clear()
    this.next=0
    return Array.from(cuts,([id,seconds])=>({type:'truncate',id,played:Math.floor(seconds*1000)}))
  }

  close(){
    if(this.closed)return
    this.closed=true
    if(this.stream)for(const track of this.stream.getTracks())track.onended=null
    shutdown(this.stream)
    this.input?.port.close()
    this.input?.disconnect()
    this.interrupt()
    void this.audio.close().catch(()=>{})
  }
}
