import {PrivacyScanner} from '../../privateMedia'

/** Sample only the explicitly selected tab/window, even while the demonstrator is on another tab. */
export type Surface='browser'|'window'
export type Sample={type:'frame';seq:number;ms:number;jpeg:string}
export const MAX_LIVE_FRAMES=32

export function shareable(stream?:MediaStream):Surface|undefined {
  const track=stream?.getVideoTracks()[0]
  if(!track||track.readyState!=='live')return
  const surface=track.getSettings().displaySurface
  if(surface==='window'||surface==='browser')return surface
}

// A single digit can change a decision even when the rest of the sheet is identical.
export function changed(last:Uint8ClampedArray|undefined,now:Uint8ClampedArray){
  if(!last||last.length!==now.length)return true
  let different=0
  for(let p=0;p<now.length;p+=4){
    if((Math.abs(last[p]-now[p])+Math.abs(last[p+1]-now[p+1])+Math.abs(last[p+2]-now[p+2]))>85
      && ++different>=6)return true
  }
  return false
}

type Grabber={grabFrame:()=>Promise<ImageBitmap>}
export function sampleScreen(stream:MediaStream,approved:Surface,initialMs:number,
  deliver:(sample:Sample)=>boolean,fail:()=>void){
  let closed=false,timer=0,seq=0,lastTime=-10000,errors=0
  let last:Uint8ClampedArray|undefined
  const start=performance.now()
  const track=stream.getVideoTracks()[0]
  const Grab=(window as unknown as {ImageCapture?:new(t:MediaStreamTrack)=>Grabber}).ImageCapture
  let capture:Grabber|undefined
  try {if(Grab&&typeof Grab.prototype.grabFrame==='function')capture=new Grab(track)}catch { /* use muted inline decoder */ }
  const video=document.createElement('video')
  video.muted=true
  video.playsInline=true
  function decode(){
    video.srcObject=stream
    void video.play().catch(()=>{})
  }
  if(!capture)decode()
  const small=document.createElement('canvas')
  small.width=480;small.height=270
  const diff=small.getContext('2d',{willReadFrequently:true})!
  const canvas=document.createElement('canvas')
  const draw=canvas.getContext('2d')!
  const scanner=new PrivacyScanner()
  const controller=new AbortController()
  function stop(){
    closed=true
    controller.abort()
    scanner.close()
    window.clearTimeout(timer)
    video.srcObject=null
    canvas.width=small.width=0
    last=undefined
  }
  function valid(){
    return !closed&&track.readyState==='live'&&!track.muted&&shareable(stream)===approved
  }
  async function tick(){
    if(closed)return
    if(!valid()){stop();fail();return}
    let bitmap:ImageBitmap|undefined
    try{
      if(capture)bitmap=await capture.grabFrame()
      if(!valid())return
      const source=bitmap??video
      const width=bitmap?.width??video.videoWidth,height=bitmap?.height??video.videoHeight
      if(!width||!height){if(++errors>5){stop();fail()}return}
      diff.drawImage(source,0,0,small.width,small.height)
      const pixels=diff.getImageData(0,0,small.width,small.height).data
      const now=performance.now()
      if(now-lastTime<1950||!changed(last,pixels)){errors=0;return}
      // Freeze once: the video may advance while OCR runs. Every retry must
      // draw from the exact same sanitized raster, never from the live track.
      const scale=Math.min(1,1600/width,1100/height)
      canvas.width=Math.round(width*scale)
      canvas.height=Math.round(height*scale)
      draw.drawImage(source,0,0,canvas.width,canvas.height)
      const safe=await scanner.protect(canvas,controller.signal)
      if(!valid())return
      let jpeg=''
      for(const edge of [1600,1280,960]){
        const factor=Math.min(1,edge/width,1100/height)
        canvas.width=Math.round(width*factor)
        canvas.height=Math.round(height*factor)
        draw.drawImage(safe,0,0,canvas.width,canvas.height)
        jpeg=canvas.toDataURL('image/jpeg',edge===1600?.82:.69).split(',')[1]
        if(jpeg.length<=330000)break
      }
      if(jpeg.length>330000){stop();fail();return}
      const ms=Math.round(initialMs+now-start)
      if(!jpeg||initialMs+performance.now()-start>120000||!valid())return
      if(deliver({type:'frame',seq:seq+1,ms,jpeg})){
        last=pixels;lastTime=now;seq++;errors=0
        if(seq>=MAX_LIVE_FRAMES)stop()
      }
    }catch(e){
      if(closed)return
      if((e as Error).message==='PRIVACY_SCAN'){stop();fail();return}
      if((e as Error).message==='PRIVATE_FRAME'){
        if(++errors>=3){stop();fail()}
        return
      }
      if(capture){capture=undefined;decode()}
      else if(++errors>=3){stop();fail()}
    }finally{
      bitmap?.close()
      if(!closed)timer=window.setTimeout(tick,700)
    }
  }
  timer=window.setTimeout(tick,500)
  return stop
}
