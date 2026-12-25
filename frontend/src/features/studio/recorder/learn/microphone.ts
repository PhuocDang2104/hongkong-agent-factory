import workletUrl from './microphone-worklet.js?no-inline&url'
import { createCapture, shutdown } from './media'

const RATE = 24000
export const MAX_VOICE = 25
export type Microphone = {stop:(discard?:boolean)=>void;stream:MediaStream;context?:AudioContext}

export function pcmWave(chunks:ArrayBuffer[]) {
  const count=chunks.reduce((total,chunk)=>total+chunk.byteLength,0)
  const header=new ArrayBuffer(44)
  const view=new DataView(header)
  const label=(offset:number,value:string)=>{
    for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i))
  }
  label(0,'RIFF')
  view.setUint32(4,36+count,true)
  label(8,'WAVEfmt ')
  view.setUint32(16,16,true)
  view.setUint16(20,1,true)
  view.setUint16(22,1,true)
  view.setUint32(24,RATE,true)
  view.setUint32(28,RATE*2,true)
  view.setUint16(32,2,true)
  view.setUint16(34,16,true)
  label(36,'data')
  view.setUint32(40,count,true)
  return new Blob([header,...chunks],{type:'audio/wav'})
}

// Prepare the audio graph before opening the device so the beginning of the first word is retained.
export async function microphone(cancelled:()=>boolean,receive:(clip:Blob)=>void,failed:()=>void):Promise<Microphone|undefined> {
  let audio: AudioContext|undefined
  if(typeof AudioContext==='function'&&typeof AudioWorkletNode==='function'){
    try {
      audio=new AudioContext({sampleRate:RATE})
      await Promise.all([audio.resume(),audio.audioWorklet.addModule(workletUrl)])
      if(audio.sampleRate!==RATE)throw Error('SAMPLE_RATE')
    } catch {
      void audio?.close()
      audio=undefined
    }
  }
  let stream:MediaStream|undefined
  function release() {
    shutdown(stream)
    void audio?.close()
    audio=undefined
  }
  if(cancelled()){release();return}
  try {
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,autoGainControl:false,
      echoCancellation:false,noiseSuppression:false},video:false})
    if(cancelled()){release();return}
    if(!audio)return createCapture(stream,'audio',receive,failed)
    const source=audio.createMediaStreamSource(stream)
    const recorder=new AudioWorkletNode(audio,'atoms-microphone',{channelCount:1,channelCountMode:'explicit'})
    const chunks:ArrayBuffer[]=[]
    let size=0,done=false
    function stop(discard=false) {
      if(done)return
      done=true
      recorder.port.close()
      source.disconnect()
      recorder.disconnect()
      release()
      if(!discard) {
        if(size<RATE/2)failed()
        else receive(pcmWave(chunks))
      }
    }
    recorder.onprocessorerror=()=>{stop(true);failed()}
    recorder.port.onmessage=({data}:{data:ArrayBuffer})=>{
      if(done)return
      if(size+data.byteLength>RATE*2*MAX_VOICE){stop();return}
      chunks.push(data)
      size+=data.byteLength
    }
    stream.getAudioTracks()[0].onended=()=>stop()
    source.connect(recorder)
    recorder.connect(audio.destination)
    return {stop,stream,context:audio}
  } catch (error) {release();throw error}
}
