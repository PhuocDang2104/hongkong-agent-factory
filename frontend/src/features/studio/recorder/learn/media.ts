import type { ImageFrame } from './contracts'
import {PrivacyScanner} from '../../privateMedia'

export const MAX_MS = 120_000
export const MAX_FRAMES = 12
export const canShare = () => typeof navigator.mediaDevices?.getDisplayMedia==='function' && typeof window.MediaRecorder==='function'
export const canSpeak = () => typeof navigator.mediaDevices?.getUserMedia==='function' && typeof window.MediaRecorder==='function'
export const shutdown = (stream?: MediaStream) => stream?.getTracks().forEach(track=>track.stop())

export async function startDisplay(practice:boolean) {
  const frameRate={ideal:12,max:20}
  // Prefer the browser's tab list without preselecting the Recorder tab.
  const options = practice
    ? {audio:false,video:{displaySurface:'browser',frameRate},preferCurrentTab:true,
        selfBrowserSurface:'include',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'} as const
    : {audio:false,video:{displaySurface:'browser',frameRate,width:{ideal:1920},height:{ideal:1080}},
        selfBrowserSurface:'include',monitorTypeSurfaces:'include',surfaceSwitching:'exclude'} as const
  const stream = await navigator.mediaDevices.getDisplayMedia(options)
  const track = stream.getVideoTracks()[0]
  if (!track || track.readyState!=='live' || stream.getAudioTracks().length) {
    shutdown(stream)
    throw Error('VIDEO_ONLY')
  }
  return stream
}

export function createCapture(stream: MediaStream, type:'video'|'audio', finished:(blob:Blob)=>void, fail:()=>void) {
  const formats=type==='video'?['video/webm;codecs=vp8','video/webm','video/mp4']:
    ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4']
  const mimeType = formats.find(f=>MediaRecorder.isTypeSupported(f))
  const recorder = new MediaRecorder(stream,{mimeType,videoBitsPerSecond:2_300_000,audioBitsPerSecond:64000})
  const chunks:Blob[]=[]
  let bytes=0, discarded=false
  function stop(drop=false) {
    if (drop) discarded=true
    if(recorder.state!=='inactive') recorder.stop()
    shutdown(stream)
  }
  recorder.ondataavailable=e=>{
    if(e.data.size && !discarded) {
      chunks.push(e.data)
      bytes+=e.data.size
      if (bytes > (type==='video'?46_000_000:1_700_000)) stop()
    }
  }
  recorder.onerror=()=>{stop(true);fail()}
  recorder.onstop=()=>{
    shutdown(stream)
    if (!discarded) {
      if(bytes) finished(new Blob(chunks,{type:(recorder.mimeType || mimeType)?.split(';')[0]}))
      else fail()
    }
  }
  stream.getTracks().forEach(track=>track.onended=()=>stop())
  recorder.start(500)
  return {stream,stop, pause:(paused:boolean)=>{
    if (paused && recorder.state==='recording') recorder.pause()
    if (!paused && recorder.state==='paused') recorder.resume()
  }}
}

function until(video:HTMLVideoElement,event:string,signal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    function done() {clean();resolve()}
    function fail() {clean();reject(Error('UNREADABLE_MEDIA'))}
    function clean() {
      window.clearTimeout(timer)
      video.removeEventListener('error',fail)
      video.removeEventListener(event,done)
      signal.removeEventListener('abort',fail)
    }
    if(signal.aborted){reject(Error('ABORT'));return}
    const timer=window.setTimeout(fail,5500)
    video.addEventListener('error',fail,{once:true})
    video.addEventListener(event,done,{once:true})
    signal.addEventListener('abort',fail,{once:true})
  })
}

function paint(video:HTMLVideoElement,canvas:HTMLCanvasElement,maxWidth:number,maxHeight:number) {
  const scale=Math.min(1,maxWidth/video.videoWidth,maxHeight/video.videoHeight)
  canvas.width=Math.round(video.videoWidth*scale)
  canvas.height=Math.round(video.videoHeight*scale)
  const context=canvas.getContext('2d',{willReadFrequently:true})!
  context.drawImage(video,0,0,canvas.width,canvas.height)
  return context
}

export type FrameReview='automatic'|'manual-demo'
export function frameScanner(review:FrameReview){
  return review==='manual-demo'?'manual-demo' as const:new PrivacyScanner()
}

export async function snapshot(video:HTMLVideoElement,signal:AbortSignal,scanner:ReturnType<typeof frameScanner>,
  ms=Math.round(video.currentTime*1000)):Promise<ImageFrame>{
  signal.throwIfAborted()
  const canvas=document.createElement('canvas')
  paint(video,canvas,1440,1000)
  const output=scanner==='manual-demo'?canvas:await scanner.protect(canvas,signal)
  signal.throwIfAborted()
  for(const quality of [.86,.73,.56,.38]) {
    const jpeg=output.toDataURL('image/jpeg',quality).split(',')[1]
    if (jpeg && jpeg.length<=420000) return {ms,jpeg}
  }
  throw Error('FRAME_TOO_LARGE')
}

type Sample={ms:number;change:number}
// Reserve the beginning and end. Balance visual changes with coverage of quiet sections.
export function keyframes(samples:Sample[],maximum=MAX_FRAMES) {
  if(samples.length<=maximum) return samples.map(sample=>sample.ms)
  const picked=[samples[0],samples.at(-1)!]
  const duration=samples.at(-1)!.ms-samples[0].ms
  while(picked.length<maximum) {
    const ranked=samples.filter(item=>!picked.includes(item)).map(item=>{
      const gap=Math.min(...picked.map(selected=>Math.abs(item.ms-selected.ms)))
      return {item,score:(1+Math.min(6,item.change*2))*Math.min(1,gap*maximum/duration)+gap/duration}
    })
    picked.push(ranked.sort((a,b)=>b.score-a.score)[0].item)
  }
  return picked.map(item=>item.ms).sort((a,b)=>a-b)
}

export async function decode(url:string,signal:AbortSignal,progress:(fraction:number)=>void,review:FrameReview='automatic') {
  const video=document.createElement('video')
  video.muted=true
  video.playsInline=true
  video.preload='auto'
  video.src=url
  const thumb=document.createElement('canvas')
  const scanner=frameScanner(review)
  async function seek(ms:number) {
    if (signal.aborted) throw Error('ABORT')
    const wait=until(video,'seeked',signal)
    video.currentTime=ms/1000
    await wait
  }
  try {
    await until(video,'loadedmetadata',signal)
    // Newly recorded WebM streams may omit their duration header until the last cluster is read.
    if(!Number.isFinite(video.duration)) await seek(1e10)
    const length=Math.floor(video.duration*1000)
    if(!video.videoWidth || !video.videoHeight || !Number.isFinite(length) || length<200) throw Error('SHORT')
    if(length>MAX_MS+500) throw Error('LONG')
    const total=Math.max(3,Math.min(60,Math.ceil(length/600)))
    const samples:Sample[]=[]
    let previous:Uint8ClampedArray|undefined
    for(let i=0;i<total;i++) {
      const ms=Math.round(40+(length-140)*i/(total-1))
      await seek(ms)
      const ctx=paint(video,thumb,240,155)
      const pixels=ctx.getImageData(0,0,thumb.width,thumb.height).data
      let change=0
      if(previous) for(let j=0;j<pixels.length;j+=4) {
        change+=Math.abs(pixels[j+1]-previous[j+1])
      }
      samples.push({ms,change:4*change/pixels.length})
      previous=pixels
      progress((i+1)/(total+MAX_FRAMES))
    }
    const selected=keyframes(samples)
    const frames:ImageFrame[]=[]
    for(const [index,ms] of selected.entries()) {
      await seek(ms)
      try{frames.push(await snapshot(video,signal,scanner,ms))}
      catch(e){if((e as Error).message!=='PRIVATE_FRAME')throw e}
      progress((total+index+1)/(total+selected.length))
    }
    if(!frames.length)throw Error('PRIVATE_FRAME')
    return {frames,length}
  } finally {
    if(scanner!=='manual-demo')scanner.close()
    video.removeAttribute('src')
    video.load()
  }
}

export function audioBytes(blob:Blob):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result).split(',')[1])
    reader.onerror=()=>reject(Error('AUDIO_READ_FAILED'))
    reader.readAsDataURL(blob)
  })
}

export function waveBlob(base64:string) {
  const raw=atob(base64)
  return new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:'audio/wav'})
}
