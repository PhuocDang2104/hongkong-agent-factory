import { useEffect, useRef } from 'react'
import { MAX_VOICE, type Microphone } from './microphone'

const BAR_MS = 48
const SPACING = 5

export function VoiceWaveform({device}:{device:Microphone}) {
  const bars=useRef<SVGPathElement>(null)
  useEffect(()=>{
    const path=bars.current!
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches||!!path.closest('.still')
    let fallback:AudioContext|undefined, input:MediaStreamAudioSourceNode|undefined
    let frame=0
    function release(){
      cancelAnimationFrame(frame)
      input?.disconnect()
      void fallback?.close()
    }
    try {
      // Tap the existing stream without changing the recorder or playing the mic back.
      const context=device.context??new AudioContext()
      if(!device.context)fallback=context
      const analyser=context.createAnalyser()
      analyser.fftSize=context.sampleRate>32000?2048:1024
      input=context.createMediaStreamSource(device.stream)
      input.connect(analyser)
      const samples=new Float32Array(analyser.fftSize)
      const heights:number[]=[]
      let last=-Infinity
      function draw(now:number){
        const count=Math.ceil(path.ownerSVGElement!.clientWidth/SPACING)
        // With reduced motion, fill one stationary timeline over the whole recording.
        const interval=still?MAX_VOICE*1000/Math.max(1,count):BAR_MS
        if(now-last>=interval){
          last=now-now%interval
          analyser.getFloatTimeDomainData(samples)
          let energy=0
          for(const value of samples)energy+=value*value
          // Compress the dynamic range so quiet speech is visible and silence stays flat.
          const rms=Math.sqrt(energy/samples.length)
          const level=Math.min(1,Math.sqrt(Math.max(0,rms-.003)*5))
          const height=Math.round(17*level)
          if(still)heights.push(height)
          else heights.unshift(height)
          heights.length=Math.min(heights.length,count+1)
          path.setAttribute('d',heights.map((h,i)=>`M${(still?i:-i)*SPACING} ${-h}V${h}`).join(''))
        }
        const shift=(now-last)/BAR_MS*SPACING
        path.style.transform=still?'translate(2px,50%)':`translate(calc(100% - ${shift+2}px),50%)`
        frame=requestAnimationFrame(draw)
      }
      frame=requestAnimationFrame(draw)
      return release
    } catch {
      // MediaRecorder can still record on devices without Web Audio.
      release()
    }
  },[device])
  return <div className="lr-wave" aria-hidden="true">
    <svg className="lr-wave-bars"><path ref={bars} fill="none" stroke="currentColor" strokeLinecap="round"/></svg>
  </div>
}
